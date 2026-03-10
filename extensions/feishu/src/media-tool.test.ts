import type { OpenClawPluginApi } from "openclaw/plugin-sdk/feishu";
import { describe, expect, it, vi } from "vitest";
import { registerFeishuMediaTools } from "./media-tool.js";
import { createToolFactoryHarness } from "./tool-factory-test-harness.js";

const downloadMessageResourceFeishuMock = vi.fn();

vi.mock("./media.js", () => ({
  downloadMessageResourceFeishu: (...args: unknown[]) => downloadMessageResourceFeishuMock(...args),
}));

function createConfig(): OpenClawPluginApi["config"] {
  return {
    channels: {
      feishu: {
        enabled: true,
        accounts: {
          a: {
            appId: "app-a",
            appSecret: "sec-a", // pragma: allowlist secret
          },
          b: {
            appId: "app-b",
            appSecret: "sec-b", // pragma: allowlist secret
          },
        },
      },
    },
  } as OpenClawPluginApi["config"];
}

describe("feishu_download_attachment tool", () => {
  it("registers when chat tools are enabled and routes account via agentAccountId / accountId", async () => {
    const { api, resolveTool } = createToolFactoryHarness(createConfig());
    registerFeishuMediaTools(api);

    const tool = resolveTool("feishu_download_attachment", { agentAccountId: "b" });

    downloadMessageResourceFeishuMock.mockResolvedValueOnce({
      buffer: Buffer.from("demo"),
      contentType: "application/octet-stream",
      fileName: "demo.bin",
    });

    await tool.execute("call-default", {
      message_id: "msg-1",
      file_key: "file-1",
      type: "file",
    });

    await tool.execute("call-override", {
      message_id: "msg-2",
      file_key: "file-2",
      type: "image",
      accountId: "a",
    });

    expect(downloadMessageResourceFeishuMock).toHaveBeenCalledTimes(2);
    const firstCall = downloadMessageResourceFeishuMock.mock.calls[0]?.[0] as {
      cfg: { appId?: string };
      messageId: string;
      fileKey: string;
      type: string;
      accountId?: string;
    };
    const secondCall = downloadMessageResourceFeishuMock.mock.calls[1]?.[0] as {
      cfg: { appId?: string };
      messageId: string;
      fileKey: string;
      type: string;
      accountId?: string;
    };

    expect(firstCall.messageId).toBe("msg-1");
    expect(firstCall.fileKey).toBe("file-1");
    expect(firstCall.type).toBe("file");
    expect(firstCall.cfg.appId).toBe("app-b");

    expect(secondCall.messageId).toBe("msg-2");
    expect(secondCall.fileKey).toBe("file-2");
    expect(secondCall.type).toBe("image");
    expect(secondCall.cfg.appId).toBe("app-a");
  });

  it("returns base64 data and metadata in tool result", async () => {
    const { api, resolveTool } = createToolFactoryHarness(createConfig());
    registerFeishuMediaTools(api);

    const tool = resolveTool("feishu_download_attachment");

    const buffer = Buffer.from("hello-world");
    downloadMessageResourceFeishuMock.mockResolvedValueOnce({
      buffer,
      contentType: "text/plain",
      fileName: "hello.txt",
    });

    const result = (await tool.execute("call", {
      message_id: "msg-3",
      file_key: "file-3",
      type: "file",
    })) as {
      details: {
        message_id: string;
        file_key: string;
        type: string;
        content_type?: string;
        file_name?: string;
        size: number;
        data_base64: string;
      };
    };

    expect(result.details.message_id).toBe("msg-3");
    expect(result.details.file_key).toBe("file-3");
    expect(result.details.type).toBe("file");
    expect(result.details.content_type).toBe("text/plain");
    expect(result.details.file_name).toBe("hello.txt");
    expect(result.details.size).toBe(buffer.length);
    expect(result.details.data_base64).toBe(buffer.toString("base64"));
  });
});

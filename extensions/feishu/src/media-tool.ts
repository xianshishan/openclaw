import { Type } from "@sinclair/typebox";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/feishu";
import { listEnabledFeishuAccounts } from "./accounts.js";
import { downloadMessageResourceFeishu } from "./media.js";
import {
  createFeishuToolClient,
  resolveAnyEnabledFeishuToolsConfig,
  resolveFeishuToolAccount,
} from "./tool-account.js";
import { jsonToolResult, toolExecutionErrorResult } from "./tool-result.js";

const FeishuDownloadAttachmentSchema = Type.Object({
  message_id: Type.String({
    description: "Feishu message_id that contains the attachment to download",
  }),
  file_key: Type.String({
    description: "file_key of the attachment in the Feishu message content",
  }),
  type: Type.String({
    description:
      'Attachment type: use "image" for images (thumbnails) or "file" for other files, audio, or video',
  }),
  accountId: Type.Optional(
    Type.String({
      description:
        "Optional Feishu account ID. If omitted, uses the agent account or configured default account.",
    }),
  ),
});

type FeishuDownloadAttachmentParams = {
  message_id: string;
  file_key: string;
  type: string;
  accountId?: string;
};

export function registerFeishuMediaTools(api: OpenClawPluginApi) {
  if (!api.config) {
    api.logger.debug?.("feishu_media: No config available, skipping media tools");
    return;
  }

  const accounts = listEnabledFeishuAccounts(api.config);
  if (accounts.length === 0) {
    api.logger.debug?.("feishu_media: No Feishu accounts configured, skipping media tools");
    return;
  }

  const toolsCfg = resolveAnyEnabledFeishuToolsConfig(accounts);
  if (!toolsCfg.chat) {
    api.logger.debug?.("feishu_media: chat tools disabled in config, skipping download tool");
    return;
  }

  api.registerTool(
    (ctx) => {
      const defaultAccountId = ctx.agentAccountId;

      return {
        name: "feishu_download_attachment",
        label: "Feishu Download Attachment",
        description:
          "Download an attachment (image/file/audio/video) from a Feishu message using message_id and file_key.",
        parameters: FeishuDownloadAttachmentSchema,
        async execute(_toolCallId, rawParams) {
          const params = rawParams as FeishuDownloadAttachmentParams;
          try {
            const account = resolveFeishuToolAccount({
              api,
              executeParams: { accountId: params.accountId },
              defaultAccountId,
            });

            const safeType = params.type === "image" ? "image" : "file";

            const { buffer, contentType, fileName } = await downloadMessageResourceFeishu({
              cfg: account.config,
              messageId: params.message_id,
              fileKey: params.file_key,
              type: safeType,
              accountId: account.accountId,
            });

            const base64 = buffer.toString("base64");

            return jsonToolResult({
              message_id: params.message_id,
              file_key: params.file_key,
              type: safeType,
              content_type: contentType,
              file_name: fileName,
              size: buffer.length,
              data_base64: base64,
            });
          } catch (err) {
            return toolExecutionErrorResult(err);
          }
        },
      };
    },
    { name: "feishu_download_attachment" },
  );

  api.logger.info?.("feishu_media: Registered feishu_download_attachment tool");
}

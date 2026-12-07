import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { open, save } from "@tauri-apps/plugin-dialog";

export interface DiscoveredPack {
  name: string;
  path: string;
  kind: "version_jar" | "resource_pack" | string;
}

export interface DiscoveredBlockMeta {
  id: string;
  zh_name: string | null;
  en_name: string | null;
  shape: string;
  top: string | null;
  bottom: string | null;
  side: string | null;
  all: string | null;
}

export interface LoadedResourcePack {
  source_path: string;
  source_name: string;
  loaded_count: number;
  block_count: number;
  has_zh_lang: boolean;
  textures: Record<string, string>;
  discovered_blocks: DiscoveredBlockMeta[];
}

export interface ProjectManifest {
  format_version: number;
  project_name: string;
  mc_version: string;
  mc_data_version: number;
  saved_at: string;
}

export interface ProjectPayload {
  manifest: ProjectManifest;
  datums_json: string;
  layers_json: string;
  voxels_json: string;
  features_json?: string;
  prefabs_json?: string;
  references_json?: string;
}

export interface ExportBlockEntry {
  x: number;
  y: number;
  z: number;
  block_id: string;
  properties?: Record<string, string>;
}

export interface ExportRegionInput {
  name: string;
  blocks: ExportBlockEntry[];
}

export interface ExportLitematicRequest {
  output_path: string;
  name: string;
  author: string;
  description: string;
  mc_data_version: number;
  litematic_version: number;
  regions: ExportRegionInput[];
}

export interface ExportLitematicResult {
  output_path: string;
  total_blocks: number;
  total_volume: number;
  region_count: number;
  size: [number, number, number];
}

export interface ExportMultiFormatRequest {
  output_path: string;
  format: "schem" | "nbt";
  name: string;
  author: string;
  mc_data_version: number;
  blocks: ExportBlockEntry[];
}

export interface ExportMultiFormatResult {
  output_path: string;
  format: string;
  total_blocks: number;
  size: [number, number, number];
}

export interface ImportedBlueprintResult {
  source_name: string;
  format: string;
  total_blocks: number;
  regions: ExportRegionInput[];
}

export interface LoadedReferenceImage {
  name: string;
  data_url: string;
}

export interface McpBridgeStatus {
  enabled: boolean;
  running: boolean;
  port: number;
  endpoint: string;
}

export interface McpRpcEventPayload {
  id: string;
  tool: string;
  args: Record<string, unknown>;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function scanMinecraftPacks(): Promise<DiscoveredPack[]> {
  if (!isTauriRuntime()) return [];
  return invoke<DiscoveredPack[]>("scan_minecraft_packs");
}

export async function loadResourcePack(
  archivePath: string,
  requestedStems: string[]
): Promise<LoadedResourcePack> {
  if (!isTauriRuntime()) {
    throw new Error("当前运行在浏览器预览模式，请通过 Tauri 桌面客户端加载本地资源包。");
  }
  return invoke<LoadedResourcePack>("load_resource_pack", {
    archivePath,
    requestedStems,
  });
}

export async function pickResourcePackDialog(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    title: "选择 Minecraft 客户端 .jar 或资源包 .zip",
    multiple: false,
    filters: [{ name: "Minecraft 资源归档", extensions: ["jar", "zip"] }],
  });
  return typeof selected === "string" ? selected : null;
}

export async function pickSaveProjectDialog(defaultName: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return save({
    title: "保存 MC-BluePrint CAD 工程文件",
    defaultPath: `${defaultName}.mcbcad`,
    filters: [{ name: "MC-BluePrint CAD 工程", extensions: ["mcbcad"] }],
  });
}

export async function pickOpenProjectDialog(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    title: "打开 MC-BluePrint CAD 工程文件",
    multiple: false,
    filters: [{ name: "MC-BluePrint CAD 工程", extensions: ["mcbcad"] }],
  });
  return typeof selected === "string" ? selected : null;
}

export async function pickImportBlueprintDialog(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    title: "导入 Minecraft 蓝图 (.litematic / .nbt)",
    multiple: false,
    filters: [{ name: "Minecraft 蓝图文件", extensions: ["litematic", "nbt"] }],
  });
  return typeof selected === "string" ? selected : null;
}

export async function pickExportBlueprintDialog(
  defaultName: string,
  ext: "litematic" | "schem" | "nbt"
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const labels: Record<string, string> = {
    litematic: "Litematica Schematic",
    schem: "Sponge / WorldEdit Schematic",
    nbt: "Minecraft Structure NBT",
  };
  return save({
    title: `导出蓝图 (.${ext})`,
    defaultPath: `${defaultName}.${ext}`,
    filters: [{ name: labels[ext], extensions: [ext] }],
  });
}

export async function pickReferenceImageDialog(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    title: "导入参考底图 (PNG / JPG / WebP)",
    multiple: false,
    filters: [{ name: "参考图片", extensions: ["png", "jpg", "jpeg", "webp"] }],
  });
  return typeof selected === "string" ? selected : null;
}

export async function pickSaveBomDialog(
  defaultName: string,
  ext: "csv" | "md"
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return save({
    title: `导出 BOM 材料清单 (.${ext})`,
    defaultPath: `${defaultName}_BOM.${ext}`,
    filters: [
      {
        name: ext === "csv" ? "CSV 表格 (Excel)" : "Markdown 清单",
        extensions: [ext],
      },
    ],
  });
}

export async function saveMcbcadProject(
  path: string,
  payload: ProjectPayload
): Promise<void> {
  return invoke<void>("save_mcbcad_project", { path, payload });
}

export async function loadMcbcadProject(path: string): Promise<ProjectPayload> {
  return invoke<ProjectPayload>("load_mcbcad_project", { path });
}

export async function exportLitematicFile(
  req: ExportLitematicRequest
): Promise<ExportLitematicResult> {
  return invoke<ExportLitematicResult>("export_litematic_file", { req });
}

export async function exportMultiFormatFile(
  req: ExportMultiFormatRequest
): Promise<ExportMultiFormatResult> {
  return invoke<ExportMultiFormatResult>("export_multi_format_file", { req });
}

export async function importBlueprintFile(
  path: string
): Promise<ImportedBlueprintResult> {
  return invoke<ImportedBlueprintResult>("import_blueprint_file", { path });
}

export async function loadReferenceImage(
  path: string
): Promise<LoadedReferenceImage> {
  return invoke<LoadedReferenceImage>("load_reference_image", { path });
}

export async function writeTextFile(path: string, content: string): Promise<void> {
  return invoke<void>("write_text_file", { path, content });
}

export async function writeBase64File(
  path: string,
  base64Data: string
): Promise<void> {
  return invoke<void>("write_base64_file", { path, base64Data });
}

export async function pickSavePosterDialog(
  defaultName: string,
  ext: "png" | "html"
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return save({
    title: ext === "png" ? "导出高清工程海报 (.png)" : "导出分层施工图册 (.html)",
    defaultPath:
      ext === "png"
        ? `${defaultName}_poster.png`
        : `${defaultName}_construction_guide.html`,
    filters: [
      {
        name: ext === "png" ? "PNG 高清工程海报" : "HTML 交互式分层施工图册",
        extensions: [ext],
      },
    ],
  });
}

export async function getMcpBridgeStatus(): Promise<McpBridgeStatus | null> {
  if (!isTauriRuntime()) return null;
  return invoke<McpBridgeStatus>("get_mcp_bridge_status");
}

export async function setMcpBridgeEnabled(
  enabled: boolean
): Promise<McpBridgeStatus | null> {
  if (!isTauriRuntime()) return null;
  return invoke<McpBridgeStatus>("set_mcp_bridge_enabled", { enabled });
}

export async function respondMcpRpc(id: string, response: unknown): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>("respond_mcp_rpc", { id, response });
}

export async function listenMcpRpcRequests(
  handler: (payload: McpRpcEventPayload) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<McpRpcEventPayload>("mcp-rpc-request", (event) => {
    handler(event.payload);
  });
}

export async function loadStyleLibraryJson(): Promise<string | null> {
  if (!isTauriRuntime()) {
    try {
      return localStorage.getItem("mcbcad_style_library_v1");
    } catch {
      return null;
    }
  }
  return invoke<string | null>("load_style_library");
}

export async function saveStyleLibraryJson(content: string): Promise<void> {
  if (!isTauriRuntime()) {
    try {
      localStorage.setItem("mcbcad_style_library_v1", content);
    } catch {
      // ignore
    }
    return;
  }
  return invoke<void>("save_style_library", { content });
}

export async function saveAutosaveProject(payload: ProjectPayload): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke<void>("save_autosave_project", { payload });
}

export async function loadAutosaveProject(): Promise<ProjectPayload | null> {
  if (!isTauriRuntime()) return null;
  return invoke<ProjectPayload | null>("load_autosave_project");
}

export async function checkAutosaveExists(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>("check_autosave_exists");
}

export async function clearAutosaveProject(): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke<void>("clear_autosave_project");
}

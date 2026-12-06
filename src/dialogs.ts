import { open } from "@tauri-apps/plugin-dialog";

export async function pickPath(directory: boolean, title: string) {
  return open({ directory, title, multiple: false });
}

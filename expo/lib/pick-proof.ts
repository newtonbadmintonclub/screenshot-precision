import { File } from "expo-file-system";
export async function pickProof() {
  const pick = await File.pickFileAsync({ mimeTypes: ["image/jpeg", "image/png"] });
  return pick.canceled ? null : pick.result;
}

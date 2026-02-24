import { PermissionLevel } from "../tools/types.js";

export const defaultPolicies: Record<string, PermissionLevel> = {
  read_file: PermissionLevel.LOW,
  ls: PermissionLevel.LOW,
  glob: PermissionLevel.LOW,
  search: PermissionLevel.LOW,
  write_file: PermissionLevel.HIGH,
  edit_file: PermissionLevel.HIGH,
  bash: PermissionLevel.HIGH,
};

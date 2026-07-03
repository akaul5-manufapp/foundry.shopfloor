import configData from "../config/wc-config.json"
import type { WcConfig } from "../types"

export function getWcConfig(): WcConfig {
  return configData as WcConfig
}

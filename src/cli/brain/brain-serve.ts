import { dirname } from 'node:path'
import { setFlagsFromString } from 'node:v8'
import { readInjectedAgentSessionId } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import { serveBrain } from '../../main/glidebox/brain/brain-cli'
import { readOrcaCliVersion } from '../cli-version'

export function runBrainServer(cwd: string): Promise<void> {
  try {
    // One of these runs for every agent session; without it indexing leaves each 30 MB bigger.
    setFlagsFromString('--semi-space-growth-factor=1')
  } catch {
    // Only Node has it.
  }
  // The build bundles this file, so the CLI's folder is not where that module would look.
  const version = readOrcaCliVersion(dirname(__dirname)) ?? '0'
  return serveBrain(cwd, version, readInjectedAgentSessionId() ?? null)
}

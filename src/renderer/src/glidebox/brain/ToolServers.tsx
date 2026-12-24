import { useState } from 'react'
import type { BrainToolServer } from '../../../../shared/glidebox/brain/brain-types'
import { reportFailure } from '../files/file-browser-tabs'
import { useTab } from './brain-actions'
import { brain, brainChanged, useAsk } from './brain-state'
import { plural } from './BrainParts'

/**
 * Claude Code's tool servers that nobody uses in a project, for a person to decide. Nothing when there are none.
 * `quiet`: one line until it is opened, and only while something is undecided.
 */
export function ToolServers({
  root,
  quiet = false
}: {
  root: string
  quiet?: boolean
}): React.JSX.Element | null {
  const { live } = useTab()
  const [open, setOpen] = useState(!quiet)
  const servers = useAsk(`servers ${root}`, () => brain().servers(root), live).value
  if (!servers || servers.unused.length + servers.leftOut.length === 0) {
    return null
  }
  if (!open) {
    return servers.unused.length === 0 ? null : (
      <p className="gbb-notice">
        {plural(servers.unused.length, 'tool server')} {servers.unused.length === 1 ? 'is' : 'are'}{' '}
        loaded here and never used.{' '}
        <button type="button" className="gbb-link" onClick={() => setOpen(true)}>
          Decide
        </button>
      </p>
    )
  }
  const choose = (names: readonly string[], choice: 'leave-out' | 'keep'): void =>
    void brain().chooseServers(root, names, choice).then(brainChanged).catch(reportFailure)
  const { unused, leftOut } = servers
  return (
    <section className="gbb-card" data-wide="" aria-label="Tool servers">
      <h3>Tool servers of Claude Code</h3>
      {unused.length > 0 ? (
        <>
          <p className="gbb-quiet">
            Sessions in this project load {unused.length === 1 ? 'this one' : 'these'}, and none on
            record used {unused.length === 1 ? 'it' : 'them'}. Left out, new sessions here start
            without; other projects keep {unused.length === 1 ? 'it' : 'them'}.
          </p>
          <ul className="gbb-problems">
            {unused.map((server) => (
              <li key={server.name}>
                <ServerName {...server} />
                <button
                  type="button"
                  className="gbb-do"
                  onClick={() => choose([server.name], 'leave-out')}
                >
                  Leave out here
                </button>
                <button
                  type="button"
                  className="gbb-do"
                  onClick={() => choose([server.name], 'keep')}
                >
                  Keep
                </button>
              </li>
            ))}
          </ul>
          {unused.length > 1 ? (
            <button
              type="button"
              className="gbb-do"
              onClick={() =>
                choose(
                  unused.map(({ name }) => name),
                  'leave-out'
                )
              }
            >
              Leave out all {unused.length}
            </button>
          ) : null}
        </>
      ) : null}
      {leftOut.length > 0 ? (
        <ul className="gbb-problems">
          {leftOut.map((name) => (
            <li key={name}>
              <span className="gbb-names">
                <span dir="auto">{name}</span>
                <small>New sessions here start without it</small>
              </span>
              <button type="button" className="gbb-do" onClick={() => choose([name], 'keep')}>
                Use again
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

const ServerName = ({ name, sessions, tokens }: BrainToolServer): React.JSX.Element => (
  <span className="gbb-names">
    <span dir="auto">{name}</span>
    <small>
      About {plural(tokens, 'token')} at the start of a session, in {plural(sessions, 'session')} so
      far
    </small>
  </span>
)

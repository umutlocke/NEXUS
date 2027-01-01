import { Fragment, memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, Image, Square, SquareCheck } from 'lucide-react'
import { inline, parse, revealed, type Block, type Inline } from './markdown'
import './message.css'

/**
 * Writes text through the copy event of the page. This works only after a click or key press and
 * needs neither the clipboard permission, which NEXUS refuses, nor a new channel.
 */
function copyText(text: string) {
  let taken = false
  const take = (e: ClipboardEvent) => {
    e.clipboardData?.setData('text/plain', text)
    e.preventDefault()
    e.stopImmediatePropagation()
    taken = true
  }
  document.addEventListener('copy', take, true)
  try {
    return document.execCommand('copy') && taken
  } finally {
    document.removeEventListener('copy', take, true)
  }
}
export function CopyButton({
  text,
  label,
  className,
  children,
}: {
  text: string
  /** Full name of the action, also shown as tooltip. */
  label: string
  className?: string
  /** Visible content. It stays in place, only the symbol reports the result. */
  children?: ReactNode
}) {
  const [state, report] = useState<'' | 'done' | 'failed'>('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <>
      <button
        type="button"
        className={['copy', className, state].filter(Boolean).join(' ')}
        title={label}
        aria-label={label}
        onClick={() => {
          report(copyText(text) ? 'done' : 'failed')
          clearTimeout(timer.current)
          timer.current = setTimeout(() => report(''), 2500)
        }}
      >
        {children}
        {state === 'done' ? <Check aria-hidden /> : <Copy aria-hidden />}
      </button>
      <span className={'copyState' + (state === 'failed' ? ' failed' : '')} role="status">
        {state === 'done' ? 'Kopiert' : state === 'failed' ? 'Kopieren nicht möglich' : ''}
      </span>
    </>
  )
}

const languages: Record<string, string> = {
  bash: 'Bash',
  c: 'C',
  cpp: 'C++',
  cs: 'C#',
  css: 'CSS',
  diff: 'Diff',
  go: 'Go',
  html: 'HTML',
  java: 'Java',
  js: 'JavaScript',
  javascript: 'JavaScript',
  json: 'JSON',
  jsx: 'JSX',
  md: 'Markdown',
  markdown: 'Markdown',
  php: 'PHP',
  powershell: 'PowerShell',
  ps1: 'PowerShell',
  py: 'Python',
  python: 'Python',
  rs: 'Rust',
  rust: 'Rust',
  sh: 'Shell',
  sql: 'SQL',
  ts: 'TypeScript',
  tsx: 'TSX',
  typescript: 'TypeScript',
  xml: 'XML',
  yaml: 'YAML',
  yml: 'YAML',
}
function Code({ lang, text }: { lang: string; text: string }) {
  const key = lang.toLowerCase()
  const name = Object.hasOwn(languages, key) ? languages[key] : lang.slice(0, 30) || 'Text'
  return (
    <div className="mdCode" role="group" aria-label={'Codeblock · ' + name}>
      <div className="mdCodeBar">
        <span>{name}</span>
        <CopyButton text={text} label="Code kopieren">
          Kopieren
        </CopyButton>
      </div>
      <pre>
        <code>{revealed(text)}</code>
      </pre>
    </div>
  )
}

/** Links never open. The real address is always visible and can be copied. */
function Address({ href, label, image }: { href: string; label: string; image: boolean }) {
  return (
    <span className="mdLink">
      {image && <Image aria-hidden />}
      {image ? 'Bild nicht geladen' + (label ? ' · ' + label : '') : label !== href && label}{' '}
      <CopyButton text={href} label={'Adresse kopieren: ' + href} className="mdAddress">
        <span>{href}</span>
      </CopyButton>
    </span>
  )
}
function Nodes({ list }: { list: Inline[] }) {
  return list.map((n, i) => {
    if (typeof n === 'string') return <Fragment key={i}>{n}</Fragment>
    switch (n.type) {
      case 'code':
        return <code key={i}>{revealed(n.text)}</code>
      case 'break':
        return <br key={i} />
      case 'link':
      case 'image':
        return <Address key={i} href={n.href} label={n.label} image={n.type === 'image'} />
      default: {
        const Tag = n.type
        return (
          <Tag key={i}>
            <Nodes list={n.children} />
          </Tag>
        )
      }
    }
  })
}
const Words = ({ text, cell }: { text: string; cell?: boolean }) => (
  <Nodes list={inline(text, cell)} />
)
function Blocks({ list }: { list: Block[] }) {
  return list.map((b, i) => {
    switch (b.type) {
      case 'text':
        return (
          <p key={i}>
            <Words text={b.text} />
          </p>
        )
      case 'heading':
        // Messages stand below the title of the chat, so their headings start at level 4.
        return (
          <div
            key={i}
            className={'mdHead mdHead' + Math.min(b.level, 4)}
            role="heading"
            aria-level={Math.min(b.level + 3, 6)}
          >
            <Words text={b.text} />
          </div>
        )
      case 'code':
        return <Code key={i} lang={b.lang} text={b.text} />
      case 'quote':
        return (
          <blockquote key={i}>
            <Blocks list={b.blocks} />
          </blockquote>
        )
      case 'list': {
        const Tag = b.start === undefined ? 'ul' : 'ol'
        return (
          <Tag key={i} start={b.start}>
            {b.items.map((item, k) => (
              <li key={k} className={item.done === undefined ? undefined : 'mdTask'}>
                {item.done !== undefined && (
                  <span role="img" aria-label={item.done ? 'Erledigt' : 'Offen'}>
                    {item.done ? <SquareCheck /> : <Square />}
                  </span>
                )}
                <Blocks list={item.blocks} />
              </li>
            ))}
          </Tag>
        )
      }
      case 'table':
        return (
          // Chromium reaches scrolling areas with Tab only if they contain nothing to focus.
          <div key={i} className="mdTable" role="group" aria-label="Tabelle" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {b.head.map((c, k) => (
                    <th key={k} scope="col" style={{ textAlign: b.align[k] }}>
                      <Words text={c} cell />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((c, k) => (
                      <td key={k} style={{ textAlign: b.align[k] }}>
                        <Words text={c} cell />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      case 'line':
        return <hr key={i} />
    }
  })
}

/** Body of a message from people and agents. Also fit for text that is still arriving. */
export const MessageText = memo(function MessageText({ text }: { text: string }) {
  const list = useMemo(() => parse(text), [text])
  return (
    <div className="md">
      <Blocks list={list} />
    </div>
  )
})

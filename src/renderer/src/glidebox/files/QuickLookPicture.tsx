import { useEffect, useState } from 'react'

/** macOS's picture of a file GlideBox has no viewer for; `fallback` when there is none. */
export function QuickLookPicture({
  path,
  fallback
}: {
  path: string
  fallback: React.ReactNode
}): React.ReactNode {
  const [picture, setPicture] = useState<{ path: string; src: string | null } | null>(null)
  useEffect(() => {
    let current = true
    void Promise.resolve(window.api.glidebox?.quickLook(path) ?? null)
      .catch(() => null)
      .then((src) => current && setPicture({ path, src }))
    return () => {
      current = false
    }
  }, [path])
  if (picture?.path !== path) {
    return null
  }
  return picture.src ? (
    <img
      src={picture.src}
      alt={path.split('/').pop()}
      data-glidebox-quick-look
      className="min-h-0 max-h-full max-w-full object-contain"
    />
  ) : (
    fallback
  )
}

import { useEffect, useState } from 'react'
import { getConnection } from './data'

// Loads a brand's connection for a provider. Returns {conn, loading, reload}.
// conn === null means not connected; conn.config holds non-secret settings.
export function useConnection(brand, provider = 'google') {
  const [conn, setConn] = useState(undefined)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!brand) return
    setConn(undefined)
    getConnection(brand.id, provider).then(({ data }) => setConn(data))
  }, [brand?.id, provider, tick])
  return { conn, loading: conn === undefined, reload: () => setTick((t) => t + 1) }
}

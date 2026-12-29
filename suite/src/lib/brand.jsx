import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { listBrands } from './data'

const BrandCtx = createContext(null)

// Holds the brands the user can access and the one currently selected.
export function BrandProvider({ children }) {
  const [brands, setBrands] = useState([])
  const [current, setCurrent] = useState(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setLoading(true)
    const { data } = await listBrands()
    setBrands(data)
    setCurrent((c) => data.find((b) => b.id === c?.id) || data[0] || null)
    setLoading(false)
  }, [])

  useEffect(() => { refresh() }, [refresh])

  return (
    <BrandCtx.Provider value={{ brands, current, setCurrent, refresh, loading }}>
      {children}
    </BrandCtx.Provider>
  )
}

export const useBrands = () => useContext(BrandCtx)

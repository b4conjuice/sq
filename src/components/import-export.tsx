import { useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import {
  ArrowDownTrayIcon,
  CheckIcon,
  DocumentDuplicateIcon,
} from '@heroicons/react/20/solid'

const textareaClassName =
  'bg-cb-blue border-cb-dusty-blue focus:border-cb-pink text-cb-white w-full rounded border p-4 font-mono text-sm outline-none'

export default function ImportExport<T>({
  object,
  setObject,
}: {
  object?: T
  setObject: Dispatch<SetStateAction<T>> | ((newObject: T) => void)
}) {
  const [importText, setImportText] = useState('')
  const [hasCopied, setHasCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const copyExport = async () => {
    if (object === undefined) {
      return
    }
    try {
      await navigator.clipboard.writeText(JSON.stringify(object, null, 2))
      setHasCopied(true)
      setError(null)
      setTimeout(() => setHasCopied(false), 1500)
    } catch {
      setError('could not copy to clipboard')
    }
  }
  const importObject = () => {
    try {
      const newObject = JSON.parse(importText) as T
      setObject(newObject)
      setImportText('')
      setError(null)
    } catch {
      setError('invalid json')
    }
  }
  return (
    <>
      {object !== undefined && (
        <>
          <textarea
            className={textareaClassName}
            defaultValue={JSON.stringify(object, null, 2)}
            readOnly
          />
          <button
            className='text-cb-yellow hover:text-cb-yellow/75 flex items-center gap-2'
            type='button'
            onClick={copyExport}
          >
            {hasCopied ? (
              <>
                <CheckIcon className='h-6 w-6' /> copied
              </>
            ) : (
              <>
                <DocumentDuplicateIcon className='h-6 w-6' /> export
              </>
            )}
          </button>
          <hr className='border-cb-white/25' />
        </>
      )}
      <textarea
        autoFocus
        className={textareaClassName}
        placeholder='paste json'
        value={importText}
        onChange={event => {
          setImportText(event.target.value)
        }}
      />
      {error && <p className='text-sm text-red-500'>{error}</p>}
      <button
        className='text-cb-yellow hover:text-cb-yellow/75 flex items-center gap-2 disabled:pointer-events-none disabled:opacity-25'
        type='button'
        onClick={importObject}
        disabled={importText.trim() === ''}
      >
        <ArrowDownTrayIcon className='h-6 w-6' /> import
      </button>
    </>
  )
}

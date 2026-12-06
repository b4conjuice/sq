import { useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import {
  ArrowDownTrayIcon,
  CheckIcon,
  DocumentDuplicateIcon,
  XMarkIcon,
} from '@heroicons/react/20/solid'

const textareaClassName =
  'bg-cb-blue border-cb-dusty-blue focus:border-cb-pink text-cb-white w-full rounded border p-4 font-mono text-sm outline-none'

export default function ImportExport<T>({
  object,
  setObject,
  validate,
}: {
  object?: T
  setObject: Dispatch<SetStateAction<T>> | ((newObject: T) => void)
  validate?: (value: unknown) => value is T
}) {
  const [importText, setImportText] = useState('')
  const [hasCopied, setHasCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingImport, setPendingImport] = useState<{ value: T } | null>(null)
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
    let parsed: unknown
    try {
      parsed = JSON.parse(importText)
    } catch {
      setError('invalid json')
      setPendingImport(null)
      return
    }
    if (validate !== undefined && !validate(parsed)) {
      setError('invalid data')
      setPendingImport(null)
      return
    }
    setError(null)
    setPendingImport({ value: parsed as T })
  }
  const confirmImport = () => {
    if (pendingImport === null) {
      return
    }
    setObject(pendingImport.value)
    setPendingImport(null)
    setImportText('')
    setError(null)
  }
  return (
    <>
      {object !== undefined && (
        <>
          <textarea
            className={textareaClassName}
            value={JSON.stringify(object, null, 2)}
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
          setPendingImport(null)
        }}
      />
      {error && <p className='text-sm text-red-500'>{error}</p>}
      {pendingImport === null ? (
        <button
          className='text-cb-yellow hover:text-cb-yellow/75 flex items-center gap-2 disabled:pointer-events-none disabled:opacity-25'
          type='button'
          onClick={importObject}
          disabled={importText.trim() === ''}
        >
          <ArrowDownTrayIcon className='h-6 w-6' /> import
        </button>
      ) : (
        <div className='flex items-center gap-4'>
          <p>replace existing data?</p>
          <button
            className='flex items-center gap-2 text-green-700 hover:text-green-700/75'
            type='button'
            aria-label='confirm import'
            onClick={confirmImport}
          >
            <CheckIcon className='h-6 w-6' /> confirm
          </button>
          <button
            className='flex items-center gap-2 text-red-700 hover:text-red-700/75'
            type='button'
            aria-label='cancel import'
            onClick={() => {
              setPendingImport(null)
            }}
          >
            <XMarkIcon className='h-6 w-6' /> cancel
          </button>
        </div>
      )}
    </>
  )
}

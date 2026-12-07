import { useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { ArrowUpTrayIcon } from '@heroicons/react/20/solid'

import ImportExport from '@/components/import-export'
import Modal from '@/components/modal'

export default function ImportExportModal<T>({
  object,
  setObject,
  validate,
}: {
  object?: T
  setObject: Dispatch<SetStateAction<T>> | ((newObject: T) => void)
  validate?: (value: unknown) => value is T
}) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button
        className='text-cb-yellow hover:text-cb-yellow/75 disabled:pointer-events-none disabled:opacity-25'
        type='button'
        aria-label='import / export'
        onClick={() => {
          setIsOpen(true)
        }}
      >
        <ArrowUpTrayIcon className='h-6 w-6' />
      </button>
      <Modal title='import / export' isOpen={isOpen} setIsOpen={setIsOpen}>
        <ImportExport
          object={object}
          setObject={setObject}
          validate={validate}
        />
      </Modal>
    </>
  )
}

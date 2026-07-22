import { useId, useState } from 'react'

interface WorkingDirectoryEditorProps {
  onWriteFile: (path: string, content: string) => void
}

function WorkingDirectoryEditor({ onWriteFile }: WorkingDirectoryEditorProps) {
  const [path, setPath] = useState('')
  const [content, setContent] = useState('')
  const pathId = useId()
  const contentId = useId()

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedPath = path.trim()
    if (trimmedPath.length === 0) return

    onWriteFile(trimmedPath, content)
    setPath('')
    setContent('')
  }

  return (
    <form onSubmit={handleSubmit}>
      <div>
        <label htmlFor={pathId}>File path</label>
        <input
          id={pathId}
          value={path}
          onChange={(event) => setPath(event.target.value)}
          autoComplete="off"
        />
      </div>
      <div>
        <label htmlFor={contentId}>File content</label>
        <textarea
          id={contentId}
          value={content}
          onChange={(event) => setContent(event.target.value)}
        />
      </div>
      <button type="submit" className="btn btn-secondary">
        Write file
      </button>
    </form>
  )
}

export default WorkingDirectoryEditor

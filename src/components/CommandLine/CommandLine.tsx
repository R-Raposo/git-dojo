import './CommandLine.css'

interface CommandLineProps {
  command: string
}

function CommandLine({ command }: CommandLineProps) {
  return (
    <div className="command-line">
      <code>{command}</code>
    </div>
  )
}

export default CommandLine

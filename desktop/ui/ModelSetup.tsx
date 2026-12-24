import { Button } from '../../src/components/Button.tsx'
import settings from '../../src/screens/Settings.module.css'
import { tested, type State } from '../shared.ts'
import styles from './App.module.css'
import { send } from './bridge.ts'

const gigabytes = (bytes: number) => `${(bytes / 1e9).toFixed(1)} GB`
const memory = (bytes: number) => `${Math.round(bytes / 1024 ** 3)} GB`

const advice = {
  good: 'This computer can run it.',
  slow: 'This computer can run it without a suitable graphics card, but slowly. Answers take minutes, and the agent will often run out of time.',
  weak: 'This computer is too weak for this model. It needs a graphics card with 8 GB of memory, or 16 GB of main memory. You can use Inset without a model.',
}

export function ModelSetup({ setup }: { setup: State['setup'] }) {
  const { state, received, size, problem, gpu } = setup
  const busy = state === 'downloading' || state === 'checking'
  return (
    <>
      <p className={settings.line}>
        Recommended: {tested.name}, made by {tested.maker}. {gigabytes(tested.size)} to download, {tested.license} license.
      </p>
      <p className={settings.line}>
        Found {memory(setup.memory)} of memory and {gpu ? `${gpu.name} with ${memory(gpu.memory)}` : 'no graphics card that Inset can measure'}. {advice[setup.advice]}
      </p>
      <div className={settings.row}>
        <p className={settings.hint} role="status">
          {problem ??
            (state === 'checking'
              ? 'Checking the file.'
              : received
                ? `${gigabytes(received)} of ${gigabytes(size)}${state === 'paused' ? ', paused' : ''}`
                : 'Downloads from huggingface.co when you press the button. Inset checks the file before using it.')}
        </p>
        <span className={styles.buttons} data-inline>
          <Button disabled={state === 'checking'} onClick={() => send({ type: busy ? 'stopGetModel' : 'getModel' })}>
            {busy ? 'Pause' : received ? 'Continue' : `Download ${gigabytes(tested.size)}`}
          </Button>
        </span>
      </div>
      {busy && <progress className={styles.progress} max={size} value={received} aria-label="Model download" />}
    </>
  )
}

import { tabsReduce, type Tabs } from '../shell/tabs.ts'
import { urlForStep } from './pages/routes.ts'
import { startTabs } from './tabs.ts'
import { plan, sampleTask } from './task.ts'
import { newWorld, worldReduce, type Action, type World } from './world.ts'

type Simple = Exclude<Action['type'], 'start' | 'observe' | 'message' | 'edit' | 'fail'>

export const run = (world: World, ...types: Simple[]) =>
  types.reduce((next, type) => worldReduce(next, { type }), world)

export const begin = (task: string) => worldReduce(newWorld, { type: 'start', task, ...plan(task) })

export const planning = begin(sampleTask)
export const step4 = run(planning, 'planned', 'advance', 'advance', 'advance')
export const share = run(step4, 'advance', 'advance')
export const pay = run(share, 'approve', 'advance')

export const payTabs = Array.from({ length: pay.agent.current + 1 }, (_, step) => step).reduce<Tabs>(
  (tabs, step) => tabsReduce(tabs, { type: 'agentGo', url: urlForStep(step), show: true }),
  tabsReduce(startTabs, { type: 'agentStart' }),
)

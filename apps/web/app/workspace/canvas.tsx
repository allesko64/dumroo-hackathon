'use client'
import { useMemo } from 'react'
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  useNodesState,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import { GitMerge, Pill, Stethoscope, FlaskConical, UsersRound, UserRound } from 'lucide-react'
import { diagnoses, filterOrder, labs, type Query } from '@helix/shared'

export const parts = filterOrder
export type Part = (typeof parts)[number]
export const labels = {
  diagnosis: 'Diagnosis',
  drug: 'Medication',
  age: 'Age',
  lab: 'Lab result',
  join: 'Match',
  patients: 'Cohort',
}
const icons = {
  diagnosis: Stethoscope,
  drug: Pill,
  age: UserRound,
  lab: FlaskConical,
  join: GitMerge,
  patients: UsersRound,
}
type Block = Node<{ kind: keyof typeof labels; value: string; active: boolean }, 'condition'>
function Condition({ data: { kind, value, active } }: NodeProps<Block>) {
  const Icon = icons[kind]
  return (
    <div className={'block-node ' + kind + (active ? ' chosen' : '')}>
      {kind === 'join' && <Handle type="target" position={Position.Left} />}
      <div>
        <Icon size={17} />
        {labels[kind]}
      </div>
      <strong>{value}</strong>
      {kind !== 'join' && <Handle type="source" position={Position.Right} />}
    </div>
  )
}
const nodeTypes = { condition: Condition }
export function Canvas({
  query: q,
  active,
  select,
}: {
  query: Query
  active: Part | 'join'
  select: (p: Part | 'join') => void
}) {
  const fields = parts.filter((p) => q[p] !== null)
  const keys = fields.join('-')
  const initial = useMemo(() => {
    const rows = keys ? keys.split('-') : ['patients']
    return [...rows, 'join'].map((key, i) => ({
      id: key,
      type: 'condition' as const,
      position: { x: key === 'join' ? 370 : 0, y: key === 'join' ? (rows.length - 1) * 55 : i * 110 },
      data: { kind: key as keyof typeof labels, value: '', active: false },
    }))
  }, [keys])
  const [nodes, , onNodesChange] = useNodesState<Block>(initial)

  const values = {
    diagnosis: q.diagnosis ? diagnoses[q.diagnosis] : '',
    drug: q.drug ?? '',
    age: !Number.isFinite(q.age)
      ? 'Set an age'
      : q.age + '+ ' + (q.drug ? 'at first dose' : 'at dataset end'),
    lab: q.lab
      ? labs[q.lab.code].name +
        ' ' +
        q.lab.op +
        ' ' +
        (Number.isFinite(q.lab.value) ? q.lab.value : '…') +
        (labs[q.lab.code].unit === '%' ? '%' : ' ' + labs[q.lab.code].unit) +
        (q.lab.timing === 'any' ? '' : ' · ' + q.lab.timing)
      : '',
    patients: 'All patients',
    join: fields.length > 1 ? (q.join === 'and' ? 'All conditions' : 'Any condition') : 'Patient count',
  }
  const decorated = nodes.map((n) => ({
    ...n,
    data: { ...n.data, value: values[n.data.kind], active: n.id === active },
  }))
  const links = initial.slice(0, -1).map((n) => ({
    id: 'link-' + n.id,
    source: n.id,
    target: 'join',
    style: { stroke: '#546e6e', strokeWidth: 1.6 },
  }))
  return (
    <>
      <div className="compact-nodes" aria-label="Cohort conditions">
        {decorated.map(({ data: { kind, value, active } }) => {
          const Icon = icons[kind]
          return (
            <button
              type="button"
              key={kind}
              className={'block-node ' + kind + (active ? ' chosen' : '')}
              onClick={() => select(kind === 'patients' ? 'join' : kind)}
            >
              <Icon size={16} />
              <span>{labels[kind]}</span>
              <strong>{value}</strong>
            </button>
          )
        })}
      </div>
      <div className="canvas">
        <ReactFlow
          nodes={decorated}
          edges={links}
          nodeTypes={nodeTypes}
          colorMode="dark"
          fitView
          minZoom={0.32}
          maxZoom={1.6}
          fitViewOptions={{ padding: 0.15, maxZoom: 1.14 }}
          nodesConnectable={false}
          edgesFocusable={false}
          onNodesChange={onNodesChange}
          onNodeClick={(_, node) => select(node.id === 'patients' ? 'join' : (node.id as Part | 'join'))}
          deleteKeyCode={null}
          zoomOnScroll={false}
          preventScrolling={false}
        >
          <Background gap={20} color="#323539" />
          <Controls position="bottom-right" orientation="horizontal" showInteractive={false} />
        </ReactFlow>
      </div>
    </>
  )
}

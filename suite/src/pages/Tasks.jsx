import { useBrands } from '../lib/brand.jsx'
import RecordManager from '../components/RecordManager.jsx'

export default function Tasks() {
  const { current } = useBrands()
  return (
    <RecordManager
      brand={current} kind="task" title="Tasks" sub={`${current?.name || ''} · marketing to-dos`}
      intro="Track marketing tasks for this brand."
      addLabel="Add task"
      fields={[
        { name: 'task', label: 'Task', type: 'text', required: true, placeholder: 'What needs doing' },
        { name: 'priority', label: 'Priority', type: 'select', options: ['High', 'Normal', 'Low'] },
        { name: 'status', label: 'Status', type: 'select', options: ['Open', 'In progress', 'Done'] },
        { name: 'notes', label: 'Notes', type: 'textarea', placeholder: 'Details…' },
      ]}
      renderRow={(d) => (
        <>
          <b>{d.task}</b>
          {d.status && <span className={'pill ' + (d.status === 'Done' ? 'ok' : 'off')} style={{ marginLeft: 8 }}>{d.status}</span>}
          {d.priority && <span className="pill off" style={{ marginLeft: 6 }}>{d.priority}</span>}
          {d.notes && <p style={{ marginTop: 6 }}>{d.notes}</p>}
        </>
      )}
    />
  )
}

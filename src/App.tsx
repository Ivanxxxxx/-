import { useRef, useState } from 'react';
import {
  DndContext, DragOverlay, PointerSensor, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { Info, X } from 'lucide-react';
import Toolbar from './components/Toolbar';
import PersonPanel from './components/PersonPanel';
import Canvas from './components/Canvas';
import AssetLibrary from './components/AssetLibrary';
import { BatchModal, NewPlanModal, PersonModal } from './components/Modals';
import FloorPlanModal from './components/FloorPlanModal';
import RosterImportModal from './components/RosterImportModal';
import { useStore } from './store';

export default function App() {
  const captureRef = useRef<HTMLDivElement>(null);
  const [placingDoor, setPlacingDoor] = useState(false);
  const [modal, setModal] = useState<'batch' | 'person' | 'newplan' | 'floorplan' | 'roster' | null>(null);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<string | null>(null);
  const [draggingPerson, setDraggingPerson] = useState<string | null>(null);
  const { toast, clearToast, project, assignPerson, notify } = useStore();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const openEdit = (id: string) => { setEditingPerson(id); setModal('person'); };
  const openAdd = () => { setEditingPerson(null); setModal('person'); };

  const handleDragStart = (e: DragStartEvent) => {
    const id = String(e.active.id);
    setDraggingPerson(id.startsWith('person:') ? id.slice(7) : null);
  };

  const handleDragEnd = (e: DragEndEvent) => {
    setDraggingPerson(null);
    const activeId = String(e.active.id);
    if (!activeId.startsWith('person:')) return;
    const personId = activeId.slice(7);
    const overId = e.over ? String(e.over.id) : null;
    if (!overId) return;

    if (overId === 'pool') {
      useStore.getState().unassignPerson(personId);
      return;
    }
    if (overId.startsWith('seat:')) {
      const [, tableId, seatId] = overId.split(':');
      const source = e.active.data.current;
      const store = useStore.getState();
      const activePlan = project.plans.find((p) => p.id === project.activePlanId);
      const targetSeat = activePlan?.tables.find((t) => t.id === tableId)?.seats.find((s) => s.id === seatId);

      // 座位间交换：在同一笔提交中互换两人的座位，避免二次清除
      if (source?.type === 'seated' && source.tableId && source.seatId && targetSeat?.personId && targetSeat.personId !== personId) {
        const otherId = targetSeat.personId;
        const srcTable = source.tableId as string;
        const srcSeat = source.seatId as string;
        store.commit((d) => {
          const plan = d.plans.find((p) => p.id === d.activePlanId);
          const from = plan?.tables.find((t) => t.id === srcTable)?.seats.find((s) => s.id === srcSeat);
          const to = plan?.tables.find((t) => t.id === tableId)?.seats.find((s) => s.id === seatId);
          if (from && to) { to.personId = personId; from.personId = otherId; }
        });
        const person = project.people.find((p) => p.id === personId);
        const other = project.people.find((p) => p.id === otherId);
        if (person && other) notify(`${person.name} 与 ${other.name} 已交换座位`);
        return;
      }
      assignPerson(personId, tableId, seatId);
      const person = project.people.find((p) => p.id === personId);
      const table = activePlan?.tables.find((t) => t.id === tableId);
      if (person && table) notify(`${person.name} → ${table.name}`);
    }
  };

  const dragged = project.people.find((p) => p.id === draggingPerson);

  return (
    <div className="app-shell flex flex-col overflow-hidden bg-paper text-ink">
      <Toolbar
        captureRef={captureRef}
        placingDoor={placingDoor}
        setPlacingDoor={setPlacingDoor}
        onBatch={() => setModal('batch')}
        onNewPlan={() => setModal('newplan')}
        onFloorPlan={() => setModal('floorplan')}
        onRosterImport={() => setModal('roster')}
        assetsOpen={assetsOpen}
        onToggleAssets={() => setAssetsOpen((v) => !v)}
      />
      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="flex min-h-0 flex-1">
          <PersonPanel onAdd={openAdd} onEdit={openEdit} />
          <Canvas
            captureRef={captureRef}
            placingDoor={placingDoor}
            onDoorPlaced={() => setPlacingDoor(false)}
            onEditPerson={openEdit}
          />
          {assetsOpen && <AssetLibrary onClose={() => setAssetsOpen(false)} />}
        </div>
        <DragOverlay dropAnimation={null}>
          {dragged && (
            <div className="pointer-events-none cursor-grabbing rounded-lg border border-accent bg-white px-3 py-1.5 text-xs font-semibold text-ink shadow-xl">
              {dragged.name}
              <div className="text-[10px] font-normal text-ink-soft">{dragged.title}</div>
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {modal === 'batch' && <BatchModal onClose={() => setModal(null)} />}
      {modal === 'person' && <PersonModal personId={editingPerson} onClose={() => setModal(null)} />}
      {modal === 'newplan' && <NewPlanModal onClose={() => setModal(null)} />}
      {modal === 'floorplan' && <FloorPlanModal onClose={() => setModal(null)} />}
      {modal === 'roster' && <RosterImportModal onClose={() => setModal(null)} />}

      {toast && (
        <div data-toast className="pop-in fixed bottom-[96px] left-1/2 z-[200] flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-3.5 py-[7px] text-[11.5px] font-medium text-white/95 shadow-pop">
          <Info size={12} className="text-white/60" /> {toast}
          <button type="button" onClick={clearToast} className="ml-1 text-white/40 transition hover:text-white"><X size={11} /></button>
        </div>
      )}
    </div>
  );
}

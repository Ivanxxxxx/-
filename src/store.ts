import { create } from 'zustand';
import type { Door, FloorPlan, Person, Plan, ProjectData, SceneType, Seat, TableItem, TableShape } from './types';
import { ROLE_LABEL, SCENE_LABEL, uid } from './types';
import { assignRoles, createTable, generateTables, makeSeats, sceneToShape, shapeSize } from './lib/geometry';

const STORAGE_KEY = 'banquet-seating-project-v1';
const MAX_HISTORY = 60;

function makePlan(scene: SceneType, name: string): Plan {
  return {
    id: uid(),
    name,
    scene,
    tables: [],
    doors: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function initialProject(): ProjectData {
  const plan = makePlan('round', '默认方案');
  return {
    name: '未命名宴会',
    people: [],
    plans: [plan],
    activePlanId: plan.id,
    canvas: { w: 1600, h: 1000 },
  };
}

function load(): ProjectData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectData;
      if (parsed.plans?.length && parsed.people) return parsed;
    }
  } catch {
    // 数据损坏时回退到初始状态
  }
  return initialProject();
}

function persist(data: ProjectData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 存储配额不足时静默降级
  }
}

interface State {
  project: ProjectData;
  past: ProjectData[];
  future: ProjectData[];
  dragSnapshot: ProjectData | null;
  selectedTableId: string | null;
  selectedPersonId: string | null;
  zoom: number;
  showGrid: boolean;
  showNames: boolean;
  toast: string | null;
}

interface Actions {
  commit: (fn: (draft: ProjectData) => void) => void;
  undo: () => void;
  redo: () => void;
  beginDrag: () => void;
  moveTable: (id: string, x: number, y: number) => void;
  endDrag: () => void;
  notify: (msg: string) => void;
  clearToast: () => void;
  setProjectName: (name: string) => void;
  selectTable: (id: string | null) => void;
  selectPerson: (id: string | null) => void;
  setZoom: (zoom: number) => void;
  toggleGrid: () => void;
  toggleNames: () => void;
  replaceProject: (data: ProjectData) => void;
  loadSample: () => void;
  addPlan: (scene: SceneType, name?: string) => void;
  switchPlan: (id: string) => void;
  renamePlan: (id: string, name: string) => void;
  deletePlan: (id: string) => void;
  duplicatePlan: (id: string) => void;
  addTable: () => void;
  addTables: (count: number, seatsPerTable: number) => void;
  updateTable: (id: string, patch: Partial<TableItem>) => void;
  deleteTable: (id: string) => void;
  rotateTable: (id: string, delta: number) => void;
  resizeTable: (id: string, w: number, h: number) => void;
  setTableSeats: (id: string, count: number) => void;
  clearTable: (id: string) => void;
  clearAllTables: () => void;
  setFloorPlan: (plan: FloorPlan) => void;
  removeFloorPlan: () => void;
  addDoor: (x: number, y: number) => void;
  updateDoor: (id: string, patch: Partial<Door>) => void;
  deleteDoor: (id: string) => void;
  applyDoorRoles: () => void;
  changeScene: (scene: SceneType) => void;
  importRosterPlan: (roster: import('./lib/rosterImport').ParsedRoster, people: Omit<Person, 'id'>[]) => void;
  addPerson: (person: Omit<Person, 'id'>) => void;
  addPeople: (people: Omit<Person, 'id'>[]) => void;
  updatePerson: (id: string, patch: Partial<Person>) => void;
  deletePerson: (id: string) => void;
  clearPeople: () => void;
  assignPerson: (personId: string | null, tableId: string, seatId: string) => void;
  unassignPerson: (personId: string) => void;
  autoSeat: () => void;
  clearAllSeats: () => void;
}

const currentPlan = (d: ProjectData): Plan => {
  let plan = d.plans.find((p) => p.id === d.activePlanId);
  if (!plan) {
    plan = d.plans[0];
    d.activePlanId = plan.id;
  }
  return plan;
};

export const useStore = create<State & Actions>((set, get) => ({
  project: load(),
  past: [],
  future: [],
  dragSnapshot: null,
  selectedTableId: null,
  selectedPersonId: null,
  zoom: 1,
  showGrid: true,
  showNames: true,
  toast: null,

  commit: (fn) => {
    const { project, past } = get();
    const draft: ProjectData = JSON.parse(JSON.stringify(project));
    fn(draft);
    currentPlan(draft).updatedAt = Date.now();
    persist(draft);
    set({ project: draft, past: [...past, project].slice(-MAX_HISTORY), future: [] });
  },
  undo: () => {
    const { past, future, project } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    persist(prev);
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future].slice(0, MAX_HISTORY) });
  },
  redo: () => {
    const { future, past, project } = get();
    if (!future.length) return;
    const next = future[0];
    persist(next);
    set({ project: next, past: [...past, project].slice(-MAX_HISTORY), future: future.slice(1) });
  },
  beginDrag: () => set({ dragSnapshot: get().project }),
  moveTable: (id, x, y) => {
    // 拖拽过程不入历史栈，松开时由 endDrag 统一提交
    set((s) => {
      const draft: ProjectData = JSON.parse(JSON.stringify(s.project));
      const t = currentPlan(draft).tables.find((item) => item.id === id);
      if (t) { t.x = x; t.y = y; }
      return { project: draft };
    });
  },
  endDrag: () => {
    const { dragSnapshot, project, past } = get();
    if (!dragSnapshot) return;
    persist(project);
    set({
      past: JSON.stringify(dragSnapshot) === JSON.stringify(project) ? past : [...past, dragSnapshot].slice(-MAX_HISTORY),
      future: [],
      dragSnapshot: null,
    });
  },
  notify: (msg) => {
    set({ toast: msg });
    window.setTimeout(() => { if (get().toast === msg) set({ toast: null }); }, 2600);
  },
  clearToast: () => set({ toast: null }),
  setProjectName: (name) => get().commit((d) => { d.name = name; }),
  selectTable: (id) => set({ selectedTableId: id }),
  selectPerson: (id) => set({ selectedPersonId: id }),
  setZoom: (zoom) => set({ zoom: Math.max(0.4, Math.min(2, zoom)) }),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleNames: () => set((s) => ({ showNames: !s.showNames })),
  replaceProject: (data) => get().commit((d) => Object.assign(d, data)),
  loadSample: () => {
    const demoPeople: Omit<Person, 'id'>[] = [
      { name: '张明远', title: '董事长', org: '华辰集团', rank: 100, tags: ['主宾'], note: '忌辛辣', gender: '男' },
      { name: '李婉清', title: '总经理', org: '华辰集团', rank: 90, tags: [], note: '', gender: '女' },
      { name: '王建国', title: '副市长', org: '市商务局', rank: 95, tags: ['贵宾'], note: '', gender: '男' },
      { name: '陈思雨', title: '市场总监', org: '星辰科技', rank: 70, tags: [], note: '素食', gender: '女' },
      { name: '刘志强', title: '技术总监', org: '星辰科技', rank: 68, tags: [], note: '', gender: '男' },
      { name: '赵雅琴', title: '财务总监', org: '星辰科技', rank: 65, tags: [], note: '', gender: '女' },
      { name: '孙浩然', title: '运营经理', org: '星辰科技', rank: 55, tags: [], note: '', gender: '男' },
      { name: '周敏', title: '人力资源经理', org: '星辰科技', rank: 52, tags: [], note: '', gender: '女' },
      { name: '吴天成', title: '销售主管', org: '星辰科技', rank: 45, tags: [], note: '', gender: '男' },
      { name: '郑晓琳', title: '项目经理', org: '星辰科技', rank: 42, tags: [], note: '', gender: '女' },
      { name: '何俊杰', title: '产品经理', org: '星辰科技', rank: 40, tags: [], note: '', gender: '男' },
      { name: '马丽', title: '行政主管', org: '星辰科技', rank: 35, tags: [], note: '', gender: '女' },
    ];
    get().commit((d) => {
      d.name = '星辰科技 · 年度答谢晚宴';
      d.people = demoPeople.map((p) => ({ ...p, id: uid() }));
      const plan = currentPlan(d);
      plan.tables = generateTables('round', 3, 320, 260, 8);
      plan.doors = [{ id: uid(), x: 800, y: 950, side: 'bottom', label: '入口' }];
      plan.tables = plan.tables.map((t) => assignRoles(t, plan.doors));
    });
    get().notify('已载入示例数据');
  },

  addPlan: (scene, name) => {
    get().commit((d) => {
      const plan = makePlan(scene, name ?? `${SCENE_LABEL[scene]} ${d.plans.length + 1}`);
      d.plans.push(plan);
      d.activePlanId = plan.id;
    });
    get().notify('已新建方案');
  },
  switchPlan: (id) => set((s) => ({ project: { ...s.project, activePlanId: id }, selectedTableId: null })),
  renamePlan: (id, name) => get().commit((d) => { const p = d.plans.find((x) => x.id === id); if (p) p.name = name; }),
  deletePlan: (id) => {
    if (get().project.plans.length <= 1) return get().notify('至少保留一个方案');
    get().commit((d) => {
      d.plans = d.plans.filter((p) => p.id !== id);
      if (d.activePlanId === id) d.activePlanId = d.plans[0].id;
    });
  },
  duplicatePlan: (id) => get().commit((d) => {
    const src = d.plans.find((p) => p.id === id);
    if (!src) return;
    const copy: Plan = JSON.parse(JSON.stringify(src));
    copy.id = uid();
    copy.name = `${src.name} 副本`;
    copy.tables = copy.tables.map((t) => ({
      ...t,
      id: uid(),
      seats: t.seats.map((s) => ({ ...s, id: uid() })),
    }));
    copy.doors = copy.doors.map((x) => ({ ...x, id: uid() }));
    d.plans.push(copy);
    d.activePlanId = copy.id;
  }),

  addTable: () => {
    const count = currentPlan(get().project).tables.length;
    get().commit((d) => {
      const p = currentPlan(d);
      const col = count % 4;
      const row = Math.floor(count / 4);
      p.tables.push(createTable(
        sceneToShape(p.scene),
        260 + col * 320,
        220 + row * 260,
        `第 ${count + 1} 桌`,
        p.scene === 'auditorium' ? 24 : 8,
      ));
    });
  },
  addTables: (count, seatsPerTable) => {
    get().commit((d) => {
      const p = currentPlan(d);
      const existing = p.tables.length;
      const shape = sceneToShape(p.scene);
      const added = generateTables(shape, count, 260 + (existing % 4) * 320, 220 + Math.floor(existing / 4) * 260, seatsPerTable);
      added.forEach((t, i) => { t.name = `第 ${existing + i + 1} 桌`; });
      p.tables.push(...added);
    });
    get().notify(`已生成 ${count} 张桌子`);
  },
  updateTable: (id, patch) => get().commit((d) => {
    const t = currentPlan(d).tables.find((x) => x.id === id);
    if (t) Object.assign(t, patch);
  }),
  deleteTable: (id) => {
    get().commit((d) => {
      const p = currentPlan(d);
      p.tables = p.tables.filter((t) => t.id !== id);
      p.tables.forEach((t, i) => { t.name = `第 ${i + 1} 桌`; });
    });
    set({ selectedTableId: null });
  },
  rotateTable: (id, delta) => get().commit((d) => {
    const t = currentPlan(d).tables.find((x) => x.id === id);
    if (t) t.rotation = (t.rotation + delta + 360) % 360;
  }),
  resizeTable: (id, w, h) => get().commit((d) => {
    const t = currentPlan(d).tables.find((x) => x.id === id);
    if (t) { t.w = Math.max(80, w); t.h = Math.max(60, h); }
  }),
  setTableSeats: (id, count) => get().commit((d) => {
    const t = currentPlan(d).tables.find((x) => x.id === id);
    if (!t) return;
    t.seats = makeSeats(t.shape, t.w, t.h, count);
  }),
  clearTable: (id) => get().commit((d) => {
    const t = currentPlan(d).tables.find((x) => x.id === id);
    if (t) t.seats.forEach((s) => { s.personId = null; });
  }),
  clearAllTables: () => {
    const count = currentPlan(get().project).tables.length;
    if (!count) return get().notify('当前没有桌子');
    get().commit((d) => { currentPlan(d).tables = []; });
    set({ selectedTableId: null });
    get().notify(`已清除 ${count} 张桌子`);
  },
  setFloorPlan: (floorPlan) => {
    get().commit((d) => { currentPlan(d).floorPlan = floorPlan; });
    get().notify('平面图已载入，可对照摆放桌子');
  },
  removeFloorPlan: () => {
    get().commit((d) => { delete currentPlan(d).floorPlan; });
    get().notify('已移除平面图');
  },

  addDoor: (x, y) => {
    get().commit((d) => {
      const p = currentPlan(d);
      p.doors.push({ id: uid(), x, y, side: y > d.canvas.h / 2 ? 'bottom' : 'top', label: `门口 ${p.doors.length + 1}` });
    });
    get().notify('已放置门口，可一键生成主位');
  },
  updateDoor: (id, patch) => get().commit((d) => {
    const door = currentPlan(d).doors.find((x) => x.id === id);
    if (door) Object.assign(door, patch);
  }),
  deleteDoor: (id) => get().commit((d) => {
    const p = currentPlan(d);
    p.doors = p.doors.filter((x) => x.id !== id);
  }),
  applyDoorRoles: () => {
    get().commit((d) => {
      const p = currentPlan(d);
      p.tables = p.tables.map((t) => assignRoles(t, p.doors));
    });
    get().notify('已按门口方向生成主位、主陪等席位');
  },

  changeScene: (scene) => {
    const { project } = get();
    const plan = currentPlan(project);
    if (plan.scene === scene) return;
    const shape: TableShape = sceneToShape(scene);
    const size = shapeSize(shape);
    get().commit((d) => {
      const p = currentPlan(d);
      p.scene = scene;
      p.tables = p.tables.map((t) => {
        // 保留原有人数与就座人员顺序，重建座位几何
        const oldPersonIds = t.seats.map((s) => s.personId);
        const count = t.seats.length || (scene === 'auditorium' ? 24 : 8);
        const updated: TableItem = {
          ...t, shape, w: size.w, h: size.h, rotation: 0,
          seats: makeSeats(shape, size.w, size.h, count),
        };
        updated.seats.forEach((s, i) => { if (oldPersonIds[i]) s.personId = oldPersonIds[i]; });
        return assignRoles(updated, p.doors);
      });
    });
    get().notify(`已切换为${SCENE_LABEL[scene]}，桌子同步更新`);
  },

  importRosterPlan: (roster, people) => {
    get().commit((d) => {
      const p = currentPlan(d);
      d.people = people.map((person) => ({ ...person, id: uid() }));
      // 门口先建立：assignRoles 依赖门口方向决定主位
      if (!p.doors.length) p.doors = [{ id: uid(), x: d.canvas.w / 2, y: d.canvas.h - 40, side: 'bottom', label: '入口' }];
      const shape: TableShape = sceneToShape(p.scene);
      const size = shapeSize(shape);
      const cellW = shape === 'round' ? 320 : 360;
      const cellH = shape === 'round' ? 320 : 240;
      const startX = 260;
      const startY = 220;

      const newTables: TableItem[] = roster.tables.map((rt, ti) => {
        const count = Math.max(rt.declaredCount || rt.people.length, rt.people.length, 2);
        const col = ti % 4;
        const row = Math.floor(ti / 4);
        const table: TableItem = {
          id: uid(), name: rt.name, shape,
          x: startX + col * cellW, y: startY + row * cellH,
          w: size.w, h: size.h, rotation: 0,
          seats: makeSeats(shape, size.w, size.h, count),
          locked: false, zone: '',
        };
        // 先按门口确定礼仪席位，再把高职务者安排到主位/主宾等位次
        return assignRoles(table, p.doors);
      });

      // 按名单顺序建人→id 映射
      const personIdByNameTitle = new Map<string, string>();
      d.people.forEach((person) => {
        personIdByNameTitle.set(`${person.name}|${person.title}`, person.id);
      });

      // 每桌内按 rank 降序排序，主位/主宾/主陪等礼仪位优先安排高职务者
      newTables.forEach((t, ti) => {
        const rt = roster.tables[ti];
        const sorted = [...rt.people].sort((a, b) => b.rank - a.rank);
        const priority = ['host', 'chief', 'deputy', 'companion'] as Seat['role'][];
        const seatOrder: Seat[] = [];
        priority.forEach((role) => {
          const seat = t.seats.find((s) => s.role === role);
          if (seat) seatOrder.push(seat);
        });
        t.seats.forEach((s) => { if (!seatOrder.includes(s)) seatOrder.push(s); });
        sorted.forEach((pp, i) => {
          if (i >= seatOrder.length) return;
          const id = personIdByNameTitle.get(`${pp.name}|${pp.title}`);
          if (id) seatOrder[i].personId = id;
        });
      });

      p.tables = newTables;
    });
  },

  addPerson: (person) => get().commit((d) => { d.people.push({ ...person, id: uid() }); }),
  addPeople: (people) => {
    get().commit((d) => { d.people.push(...people.map((p) => ({ ...p, id: uid() }))); });
    get().notify(`已导入 ${people.length} 位人员`);
  },
  updatePerson: (id, patch) => get().commit((d) => {
    const p = d.people.find((x) => x.id === id);
    if (p) Object.assign(p, patch);
  }),
  deletePerson: (id) => get().commit((d) => {
    d.people = d.people.filter((p) => p.id !== id);
    currentPlan(d).tables.forEach((t) => t.seats.forEach((s) => { if (s.personId === id) s.personId = null; }));
  }),
  clearPeople: () => get().commit((d) => {
    d.people = [];
    currentPlan(d).tables.forEach((t) => t.seats.forEach((s) => { s.personId = null; }));
  }),
  assignPerson: (personId, tableId, seatId) => get().commit((d) => {
    currentPlan(d).tables.forEach((t) => t.seats.forEach((s) => {
      if (s.personId === personId && !(t.id === tableId && s.id === seatId)) s.personId = null;
    }));
    const seat = currentPlan(d).tables.find((t) => t.id === tableId)?.seats.find((s) => s.id === seatId);
    if (seat) seat.personId = personId;
  }),
  unassignPerson: (personId) => get().commit((d) => {
    currentPlan(d).tables.forEach((t) => t.seats.forEach((s) => { if (s.personId === personId) s.personId = null; }));
  }),
  autoSeat: () => {
    const { project } = get();
    const totalSeats = currentPlan(project).tables.reduce((n, t) => n + t.seats.length, 0);
    if (!project.people.length) return get().notify('请先导入名单');
    if (!totalSeats) return get().notify('请先添加桌子');
    get().commit((d) => {
      const p = currentPlan(d);
      const sorted = [...d.people].sort((a, b) => b.rank - a.rank);
      p.tables.forEach((t) => t.seats.forEach((s) => { s.personId = null; }));
      const prioritySeats: Seat[] = [];
      p.tables.forEach((t) => {
        (['host', 'companion', 'chief', 'deputy'] as Seat['role'][]).forEach((role) => {
          const seat = t.seats.find((s) => s.role === role);
          if (seat) prioritySeats.push(seat);
        });
      });
      const rest: Seat[] = [];
      p.tables.forEach((t) => t.seats.forEach((s) => { if (!prioritySeats.includes(s)) rest.push(s); }));
      const all = [...prioritySeats, ...rest];
      sorted.forEach((person, i) => { if (i < all.length) all[i].personId = person.id; });
    });
    get().notify(`已按职务完成排位，共安排 ${Math.min(project.people.length, totalSeats)} 人`);
  },
  clearAllSeats: () => get().commit((d) => {
    currentPlan(d).tables.forEach((t) => t.seats.forEach((s) => { s.personId = null; }));
  }),
}));

export function seatedPersonIds(project: ProjectData): Set<string> {
  const ids = new Set<string>();
  const plan = project.plans.find((p) => p.id === project.activePlanId);
  plan?.tables.forEach((t) => t.seats.forEach((s) => { if (s.personId) ids.add(s.personId); }));
  return ids;
}

export function roleLabelOf(role: Seat['role']) {
  return ROLE_LABEL[role];
}

export { makePlan };

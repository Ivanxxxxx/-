import { create } from 'zustand';
import type { Door, FloorPlan, Person, Plan, ProjectData, SceneType, Seat, TableItem, TableShape } from './types';
import { DOOR_KIND_LABEL, ROLE_LABEL, SCENE_LABEL, uid } from './types';
import { assignRoles, autoTableSize, createTable, generateTables, makeSeats, orderedSeats, sceneToShape, SEAT_OFFSET } from './lib/geometry';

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
  doorKind: import('./types').DoorKind;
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
  setDoorKind: (kind: import('./types').DoorKind) => void;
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
  addDoor: (x: number, y: number, kind?: import('./types').DoorKind) => void;
  updateDoor: (id: string, patch: Partial<Door>) => void;
  moveDoor: (id: string, x: number, y: number) => void;
  resizeDoor: (id: string, width: number) => void;
  deleteDoor: (id: string) => void;
  setTableColor: (id: string, color: string | undefined) => void;
  setCanvasColor: (color: string | undefined) => void;
  applyDoorRoles: () => void;
  setMainSeat: (tableId: string, seatId: string) => void;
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
  doorKind: 'double',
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
  setDoorKind: (kind) => set({ doorKind: kind }),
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
      plan.doors = [{ id: uid(), x: 800, y: 950, side: 'bottom', kind: 'double', label: '入口' }];
      plan.tables = plan.tables.map((t) => assignRoles(t));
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
      const size = autoTableSize(shape, seatsPerTable);
      const cellW = size.w + SEAT_OFFSET * 2 + 90;
      const cellH = size.h + SEAT_OFFSET * 2 + 90;
      const added = generateTables(shape, count, 300 + (existing % 4) * cellW, 260 + Math.floor(existing / 4) * cellH, seatsPerTable);
      added.forEach((t, i) => { t.name = `第 ${existing + i + 1} 桌`; });
      p.tables.push(...added);
      // 批量新增后按需扩展画布，保证名牌可见
      const maxRight = Math.max(...p.tables.map((t) => t.x + t.w / 2 + SEAT_OFFSET + 60));
      const maxBottom = Math.max(...p.tables.map((t) => t.y + t.h / 2 + SEAT_OFFSET + 60));
      if (maxRight > d.canvas.w) d.canvas.w = Math.round(maxRight + 100);
      if (maxBottom > d.canvas.h) d.canvas.h = Math.round(maxBottom + 100);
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
    if (!t) return;
    t.w = Math.max(80, w);
    t.h = Math.max(60, h);
    // 记录原主位相对序号，缩放后尽量保持同一方位为主位
    const hostIdx = t.seats.findIndex((s) => s.role === 'host');
    const prev = t.seats.map((s) => s.personId);
    t.seats = makeSeats(t.shape, t.w, t.h, t.seats.length);
    t.seats.forEach((s, i) => { if (prev[i]) s.personId = prev[i]; });
    const newHostId = hostIdx >= 0 && t.seats[hostIdx] ? t.seats[hostIdx].id : undefined;
    t.seats = assignRoles(t, newHostId).seats;
  }),
  setTableSeats: (id, count) => get().commit((d) => {
    const t = currentPlan(d).tables.find((x) => x.id === id);
    if (!t) return;
    const prev = t.seats.map((s) => s.personId);
    // 人数变化时按新人数自动放大桌径，保证名牌不挤
    const size = autoTableSize(t.shape, count);
    t.w = size.w; t.h = size.h;
    t.seats = makeSeats(t.shape, t.w, t.h, count);
    t.seats.forEach((s, i) => { if (prev[i]) s.personId = prev[i]; });
    t.seats = assignRoles(t).seats;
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

  addDoor: (x, y, kind = 'double') => {
    get().commit((d) => {
      const p = currentPlan(d);
      p.doors.push({ id: uid(), x, y, side: y > d.canvas.h / 2 ? 'bottom' : 'top', kind, label: `${DOOR_KIND_LABEL[kind]} ${p.doors.length + 1}` });
    });
    get().notify('已放置门口');
  },
  updateDoor: (id, patch) => get().commit((d) => {
    const door = currentPlan(d).doors.find((x) => x.id === id);
    if (door) Object.assign(door, patch);
  }),
  moveDoor: (id, x, y) => {
    // 拖拽过程不入历史栈，与桌子拖动一致
    set((s) => {
      const draft: ProjectData = JSON.parse(JSON.stringify(s.project));
      const door = currentPlan(draft).doors.find((x) => x.id === id);
      if (door) { door.x = x; door.y = y; }
      return { project: draft };
    });
  },
  resizeDoor: (id, width) => get().commit((d) => {
    const door = currentPlan(d).doors.find((x) => x.id === id);
    if (door) door.width = Math.max(24, Math.min(400, width));
  }),
  setTableColor: (id, color) => get().commit((d) => {
    const t = currentPlan(d).tables.find((x) => x.id === id);
    if (t) t.color = color;
  }),
  setCanvasColor: (color) => get().commit((d) => {
    currentPlan(d).backgroundColor = color;
  }),
  deleteDoor: (id) => get().commit((d) => {
    const p = currentPlan(d);
    p.doors = p.doors.filter((x) => x.id !== id);
  }),
  applyDoorRoles: () => {
    // 兼容旧调用：按现有主位重新生成位次
    get().commit((d) => {
      const p = currentPlan(d);
      p.tables = p.tables.map((t) => assignRoles(t));
    });
    get().notify('已按主位重新生成 1、2、3… 号位');
  },
  setMainSeat: (tableId, seatId) => {
    get().commit((d) => {
      const t = currentPlan(d).tables.find((x) => x.id === tableId);
      if (t) t.seats = assignRoles(t, seatId).seats;
    });
    get().notify('已设置主位并重新生成位次');
  },

  changeScene: (scene) => {
    const { project } = get();
    const plan = currentPlan(project);
    if (plan.scene === scene) return;
    const shape: TableShape = sceneToShape(scene);
    get().commit((d) => {
      const p = currentPlan(d);
      p.scene = scene;
      p.tables = p.tables.map((t) => {
        // 保留原有人数与就座人员顺序，按人数重建合适桌径与座位
        const oldPersonIds = t.seats.map((s) => s.personId);
        const count = t.seats.length || (scene === 'auditorium' ? 24 : 8);
        const size = autoTableSize(shape, count);
        const updated: TableItem = {
          ...t, shape, w: size.w, h: size.h, rotation: 0,
          seats: makeSeats(shape, size.w, size.h, count),
        };
        updated.seats.forEach((s, i) => { if (oldPersonIds[i]) s.personId = oldPersonIds[i]; });
        return assignRoles(updated);
      });
    });
    get().notify(`已切换为${SCENE_LABEL[scene]}，桌子同步更新`);
  },

  importRosterPlan: (roster, people) => {
    get().commit((d) => {
      const p = currentPlan(d);
      d.people = people.map((person) => ({ ...person, id: uid() }));
      if (!p.doors.length) p.doors = [{ id: uid(), x: d.canvas.w / 2, y: d.canvas.h - 40, side: 'bottom', kind: 'double', label: '入口' }];
      const shape: TableShape = sceneToShape(p.scene);

      // 每桌按自身人数自适应桌径，并据此排布网格（避免大小不一的桌子重叠）
      const counts = roster.tables.map((rt) => Math.max(rt.declaredCount || rt.people.length, rt.people.length, 2));
      const sizes = counts.map((c) => autoTableSize(shape, c));
      const maxW = Math.max(...sizes.map((s) => s.w));
      const maxH = Math.max(...sizes.map((s) => s.h));
      // 每桌占用格：桌宽 + 名牌外扩 + 桌间过道
      const cellW = maxW + SEAT_OFFSET * 2 + 110;
      const cellH = maxH + SEAT_OFFSET * 2 + 120;
      // 起点让最大桌的外沿（含名牌）与画布边缘留出边距，保证不会被裁切
      const EDGE = 70;
      const startX = maxW / 2 + SEAT_OFFSET + EDGE;
      const startY = maxH / 2 + SEAT_OFFSET + EDGE;
      const n = roster.tables.length;
      // 目标列数：桌少时并排，最多 3 列（避免纵向过长），画布不够宽则自动扩宽
      const perRow = Math.min(n, 3);
      const rows = Math.ceil(n / perRow);
      const needW = Math.round(startX * 2 + (perRow - 1) * cellW);
      const needH = Math.round(startY * 2 + (rows - 1) * cellH);
      // 导入为全量替换，画布尺寸按新内容重置
      d.canvas.w = needW;
      d.canvas.h = needH;

      const newTables: TableItem[] = roster.tables.map((rt, ti) => {
        const count = counts[ti];
        const size = sizes[ti];
        const col = ti % perRow;
        const row = Math.floor(ti / perRow);
        const table: TableItem = {
          id: uid(), name: rt.name, shape,
          x: startX + col * cellW, y: startY + row * cellH,
          w: size.w, h: size.h, rotation: 0,
          seats: makeSeats(shape, size.w, size.h, count),
          locked: false, zone: '',
        };
        // 首个座位默认主位，生成 1、2、3… 位次
        return assignRoles(table);
      });

      // toPeople 的顺序与 roster 展开顺序一致，按顺序指针取 id（避免重名映射冲突）
      let personCursor = 0;
      const nextPersonId = () => d.people[personCursor++]?.id;

      // 名单顺序即排位顺序：第 1 人坐主位(1号位)，第 2 人坐 2号位，依次类推
      newTables.forEach((t, ti) => {
        const rt = roster.tables[ti];
        const seatOrder = orderedSeats(t);
        rt.people.forEach((_, i) => {
          if (i >= seatOrder.length) return;
          const id = nextPersonId();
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
      // 按桌顺序、每桌按位次（1、2、3…）依次填入高职务者
      const all: Seat[] = [];
      p.tables.forEach((t) => all.push(...orderedSeats(t)));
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

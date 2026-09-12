// ================= 动作库接口 =================
// 从 App.vue 原内联逻辑迁移：后端 /api/poses 读取 + 本地兜底动作库。

/** 从后端拉取动作库（失败会 throw，由调用方兜底回本地默认动作库） */
export async function fetchPosesFromApi() {
  const res = await fetch('/api/poses');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * 后端不可用时的本地兜底动作库。
 * ⚠️ 必须与 rehab-backend/poses.json 保持一致（在线时以后端返回为准；离线时用本兜底，
 * 否则同一动作在线/离线得分会不一致）。修改 poses.json 时请同步此处。
 */
export const DEFAULT_POSES = {
  pose1: {
    name: '双手侧平举',
    image: 'images/pose1.jpg',
    symmetric: true,
    joints: [
      { id: 'leftElbow', name: '左手肘伸直度', p1: 11, p2: 13, p3: 15, target: 180, weight: 0.25 },
      { id: 'rightElbow', name: '右手肘伸直度', p1: 12, p2: 14, p3: 16, target: 180, weight: 0.25 },
      { id: 'leftShoulder', name: '左臂抬举度', p1: 23, p2: 11, p3: 13, target: 90, weight: 0.25 },
      { id: 'rightShoulder', name: '右臂抬举度', p1: 24, p2: 12, p3: 14, target: 90, weight: 0.25 }
    ]
  },
  pose2: {
    name: '大腿前侧拉伸',
    image: 'images/pose2.jpg',
    symmetric: false,
    joints: [
      { id: 'rightKnee', name: '大腿折叠度', p1: 24, p2: 26, p3: 28, target: 35, weight: 0.4 },
      { id: 'rightHip', name: '拉伸腿后摆度', p1: 12, p2: 24, p3: 26, target: 175, weight: 0.3 },
      { id: 'spine', name: '躯干防前倾', p1: 11, p2: 23, p3: 25, target: 180, weight: 0.3 }
    ]
  },
  pose3: {
    name: '肩部前拉',
    image: 'images/pose3.jpg',
    symmetric: false,
    joints: [
      { id: 'rightElbow', name: '拉伸臂伸直度', p1: 12, p2: 14, p3: 16, target: 180, weight: 0.4 },
      { id: 'rightShoulder', name: '手臂跨胸夹角', p1: 24, p2: 12, p3: 14, target: 85, weight: 0.4 },
      { id: 'leftElbow', name: '辅助臂发力度', p1: 11, p2: 13, p3: 15, target: 70, weight: 0.2 }
    ]
  },
  pose4: {
    name: '颈部侧拉',
    image: 'images/pose4.jpg',
    symmetric: true,
    joints: [
      { id: 'leftElbow', name: '辅助臂姿态', p1: 11, p2: 13, p3: 15, target: 60, weight: 0.3 },
      { id: 'rightShoulder', name: '对侧肩防代偿', p1: 24, p2: 12, p3: 14, target: 15, weight: 0.3 },
      { id: 'spine', name: '脊柱防侧弯', p1: 11, p2: 23, p3: 25, target: 180, weight: 0.4 }
    ]
  },
  pose5: {
    name: '小腿拉伸',
    image: 'images/pose5.jpg',
    symmetric: true,
    joints: [
      { id: 'rightKnee', name: '前侧腿伸直度', p1: 24, p2: 26, p3: 28, target: 180, weight: 0.4 },
      { id: 'rightHip', name: '躯干下压幅度', p1: 12, p2: 24, p3: 26, target: 130, weight: 0.3 },
      { id: 'leftKnee', name: '后侧腿支撑度', p1: 23, p2: 25, p3: 27, target: 140, weight: 0.3 }
    ]
  }
};

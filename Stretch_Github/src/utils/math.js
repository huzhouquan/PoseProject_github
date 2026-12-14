// ================= 姿态评分数学工具 =================
// 纯函数：二维夹角计算 + 动作评分引擎。
// 从 App.vue 原内联逻辑原样迁移，仅把「按 poseId 取配置」改为直接接收 standard 配置，
// 保持算法与提示文案完全一致。

/**
 * 计算三点构成的二维夹角（p2 为顶点），结果归一化到 [0, 180]。
 * 退化保护：传入点缺失，或 p2 与 p1/p3 重合（任一向量的长度过小）时返回 null，
 * 避免 atan2(0,0) 静默给出 0 度的错误角度；调用方应把该关节当作盲区/不可评分处理。
 */
export function calculateAngle(a, b, c) {
  if (!a || !b || !c) return null;
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  if (Math.hypot(v1x, v1y) < 1e-6 || Math.hypot(v2x, v2y) < 1e-6) return null;
  let radians = Math.atan2(v2y, v2x) - Math.atan2(v1y, v1x);
  let angle = Math.abs(radians * 180.0 / Math.PI);
  if (angle > 180.0) angle = 360.0 - angle;
  return angle;
}

/**
 * O1：计算三点构成的三维夹角（p2 为顶点），返回 [0, 180]。
 * 基于三维空间向量点积，适用于 poseWorldLandmarks（真实世界坐标、视角不变），
 * 可消除 2D 投影的深度歧义/距离/侧身误差。退化保护同 calculateAngle。
 */
export function calculateAngle3D(a, b, c) {
  if (!a || !b || !c) return null;
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v1z = (a.z ?? 0) - (b.z ?? 0);
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const v2z = (c.z ?? 0) - (b.z ?? 0);
  const len1 = Math.hypot(v1x, v1y, v1z);
  const len2 = Math.hypot(v2x, v2y, v2z);
  if (len1 < 1e-6 || len2 < 1e-6) return null;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y + v1z * v2z) / (len1 * len2)));
  return Math.acos(cos) * 180.0 / Math.PI;
}

// 最小有效权重门槛：当本侧有效（非盲区、可评分）关节的权重和低于该值时，
// 本侧视为「无法评分」，由 evaluatePoseQuality 对外返回 null，
// 防止「3/4 关节盲区 + 1 个完美关节 = 100 分」这类虚高得分。
const MIN_ACTIVE_WEIGHT = 0.5;

/**
 * 核心打分引擎（支持盲区 + 自动镜像 + 智能纠错教练）。
 * @param {Array}  landmarks - MediaPipe 的关键点数组（2D 或 3D world）
 * @param {Object} standard  - 当前动作配置 { joints: [{ id, name, p1, p2, p3, target, weight }] }
 * @param {boolean} [use3d]  - O1：true 时用三维夹角（需传 poseWorldLandmarks 坐标）
 * @returns {{ score:number, isStandard:boolean, details:Object, advice:string } | null}
 */
export function evaluatePoseQuality(landmarks, standard, use3d = false) {
  if (!standard || !Array.isArray(landmarks) || landmarks.length === 0) return null;

  const calculateSide = (isMirrored) => {
    let totalScore = 0;
    let details = {};
    let activeWeightSum = 0;

    let maxExcess = 0;
    let primaryAdvice = "";

    for (let joint of standard.joints) {
      let p1_idx = (isMirrored && joint.p1 >= 11) ? (joint.p1 % 2 === 1 ? joint.p1 + 1 : joint.p1 - 1) : joint.p1;
      let p2_idx = (isMirrored && joint.p2 >= 11) ? (joint.p2 % 2 === 1 ? joint.p2 + 1 : joint.p2 - 1) : joint.p2;
      let p3_idx = (isMirrored && joint.p3 >= 11) ? (joint.p3 % 2 === 1 ? joint.p3 + 1 : joint.p3 - 1) : joint.p3;

      let pt1 = landmarks[p1_idx];
      let pt2 = landmarks[p2_idx];
      let pt3 = landmarks[p3_idx];

      let displayName = joint.name;
      if (isMirrored) {
          displayName = displayName.replace('左', '【换】').replace('右', '左').replace('【换】', '右');
      }

      // 关键点缺失防护：索引越界或 landmark 数组不完整时按盲区处理（不评分），
      // 避免 pt1.visibility 直接抛 TypeError 导致整帧评分中断
      if (!pt1 || !pt2 || !pt3) {
        details[joint.id + (isMirrored ? '_mirrored' : '')] = { name: displayName, status: "⚠️ 视野盲区(未计分)" };
        continue;
      }

      // O4 置信度连续加权：三点中任一可见度 < 0.2 视为盲区（不评分）；
      // 否则以三点最低可见度作为置信度，对关节权重做连续缩放 ——
      // 半遮挡关节对总分的贡献自动降权；全可见（conf≈1）时权重不缩放，评分与原来一致。
      let conf = Math.min(pt1.visibility ?? 0, pt2.visibility ?? 0, pt3.visibility ?? 0);
      if (conf < 0.2) {
        details[joint.id + (isMirrored ? '_mirrored' : '')] = { name: displayName, status: "⚠️ 视野盲区(未计分)" };
        continue;
      }

      // O1：use3d 时用三维夹角（视角不变），否则沿用二维夹角
      let currentAngle = use3d ? calculateAngle3D(pt1, pt2, pt3) : calculateAngle(pt1, pt2, pt3);
      // E5 退化保护：三点重合/向量过小求不出有效角度时，按盲区处理、不参与评分
      if (currentAngle === null) {
        details[joint.id + (isMirrored ? '_mirrored' : '')] = { name: displayName, status: "⚠️ 视野盲区(未计分)" };
        continue;
      }
      let diff = Math.abs(currentAngle - joint.target);
      // O3 逐关节容差窗 + 高斯软罚分：容差（tol）内满分不扣分，超出容差按高斯衰减。
      // 替代原线性罚分 100 - diff*1.5，避免小偏差被过度惩罚导致分数抖动。
      // 与 O1（3D 角度）正交：无论 currentAngle 来自 2D 还是 3D，此处只基于 diff 打分。
      const tol = joint.tol ?? 10;
      const sigma = joint.sigma ?? 20;
      const excess = Math.max(0, diff - tol);
      const jointScore = 100 * Math.exp(-(excess * excess) / (2 * sigma * sigma));

      totalScore += jointScore * joint.weight * conf;
      activeWeightSum += joint.weight * conf;

      // AI 话术生成逻辑：超出容差 5° 以上、且是当前最差的关节时生成指导建议
      if (excess > 5 && excess > maxExcess) {
          maxExcess = excess;
          let action = "需调整角度";

          // 明确的关节动作按偏差方向提示；无法确定方向时采用中性提示。
          if (displayName.includes("伸直")) action = "请进一步伸直";
          else if (displayName.includes("抬举")) action = currentAngle < joint.target ? "请继续抬高" : "请稍微放低";
          else if ((displayName.includes("折叠") || displayName.includes("弯曲") || displayName.includes("姿态") || displayName.includes("支撑"))
              && (/Elbow|Knee/i.test(joint.id))) action = currentAngle > joint.target ? "请适度增加弯曲" : "请适度减小弯曲";
          else if (displayName.includes("躯干") || displayName.includes("脊柱") || displayName.includes("肩防代偿")) action = "请对照参考调整姿态";
          else if (displayName.includes("下压") || displayName.includes("跨胸") || displayName.includes("后摆")) action = "请对照参考调整幅度";

          let partName = displayName.replace("度", "").replace("防代偿", "").replace("监测", "").replace("防侧弯", "").replace("防前倾", "");

          primaryAdvice = `⚠️ 纠正: ${partName}${action}`;
      }

      // 状态评估基于「超出容差的幅度」（excess），而非原始偏差
      let status = "✅ 优秀";
      if (excess > 15) status = "❌ 严重代偿变形";
      else if (excess > 5) status = "⚠️ 动作轻微不到位";

      details[joint.id + (isMirrored ? '_mirrored' : '')] = {
        name: displayName,
        currentAngle: Math.round(currentAngle),
        targetAngle: joint.target,
        diff: Math.round(diff),
        status: status
      };
    }

    // E4 最小有效权重门槛：有效关节太少（大多进入盲区）时本侧不评分，
    // 避免「只有一两个关节可见却得高分」的虚高场景
    if (activeWeightSum < MIN_ACTIVE_WEIGHT) return { score: -1, details: {}, advice: "" };
    return { score: Math.round(totalScore / activeWeightSum), details: details, advice: primaryAdvice };
  };

  let originalResult = calculateSide(false);
  let bestResult = originalResult;

  // E6 镜像策略：对称动作（symmetric !== false）保留「镜像取 max」，兼容左右两个方向；
  // 非对称动作（symmetric === false）锁定目标侧，避免用户只做较容易的一侧获得虚高分数。
  if (standard.symmetric !== false) {
    const mirroredResult = calculateSide(true);
    bestResult = originalResult.score >= mirroredResult.score ? originalResult : mirroredResult;
  }

  if (bestResult.score === -1) return null;

  return {
    score: bestResult.score,
    isStandard: bestResult.score >= 50,
    details: bestResult.details,
    advice: bestResult.advice
  };
}

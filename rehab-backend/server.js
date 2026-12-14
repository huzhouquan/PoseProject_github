const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();

// 🚨 绝对核心防线：这三行必须在所有 app.get / app.post 接口的最前面！
app.use(cors({ exposedHeaders: ['X-Data-Recovery'] }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const dataFile = path.join(__dirname, 'history.json');
const posesFile = path.join(__dirname, 'poses.json');
const isHistoryData = data => Array.isArray(data);
const isPosesData = data => data && typeof data === 'object' && !Array.isArray(data);
let fileSequence = 0;

const parseStoredJson = (raw, valid) => {
    const data = JSON.parse(raw);
    if (!valid(data)) throw new Error('本地数据文件格式无效');
    return data;
};
// 读取失败只回退已验证的备份，不覆盖或清空损坏文件。
const readStoredJson = (file, empty, valid, res) => {
    const backup = file + '.bak';
    if (!fs.existsSync(file) && !fs.existsSync(backup)) return empty;
    try { return parseStoredJson(fs.readFileSync(file, 'utf-8'), valid); }
    catch (error) {
        if (!fs.existsSync(backup)) throw error;
        const data = parseStoredJson(fs.readFileSync(backup, 'utf-8'), valid);
        res?.set('X-Data-Recovery', 'previous-backup');
        console.warn('本地文件读取异常，已使用上一次有效备份：', path.basename(file));
        return data;
    }
};
// 同目录临时文件写完并同步后才替换目标；失败时保留原文件。
const replaceFile = (file, content) => {
    const temporary = `${file}.${process.pid}.${++fileSequence}.tmp`;
    let descriptor;
    try {
        descriptor = fs.openSync(temporary, 'wx');
        fs.writeFileSync(descriptor, content);
        fs.fsyncSync(descriptor);
        fs.closeSync(descriptor);
        descriptor = undefined;
        fs.renameSync(temporary, file);
    } finally {
        if (descriptor !== undefined) fs.closeSync(descriptor);
        if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
};
const writeStoredJson = (file, data, valid) => {
    if (!valid(data)) throw new Error('待保存数据格式无效');
    if (fs.existsSync(file)) {
        const raw = fs.readFileSync(file, 'utf-8');
        let healthy = true;
        try { parseStoredJson(raw, valid); } catch { healthy = false; }
        if (healthy) replaceFile(file + '.bak', raw);
        else {
            // 只有备份也有效才允许继续写入；损坏原文单独保留，便于人工核对。
            readStoredJson(file, null, valid);
            const damagedCopy = `${file}.corrupt-${Date.now()}-${++fileSequence}`;
            fs.copyFileSync(file, damagedCopy, fs.constants.COPYFILE_EXCL);
        }
    } else if (fs.existsSync(file + '.bak')) parseStoredJson(fs.readFileSync(file + '.bak', 'utf-8'), valid);
    replaceFile(file, JSON.stringify(data, null, 2));
};
const readData = res => readStoredJson(dataFile, [], isHistoryData, res);
const readPosesData = res => readStoredJson(posesFile, {}, isPosesData, res);
const writeData = data => writeStoredJson(dataFile, data, isHistoryData);
const writePosesData = data => writeStoredJson(posesFile, data, isPosesData);

// 只校验新写入内容，不清洗或重算已有历史数据。
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value, max = 120) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const safeId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value) && !['__proto__', 'prototype', 'constructor'].includes(value);
// 镜像详情键由合法关节 ID 追加后缀生成，不缩短原关节 ID 的允许长度。
const safeAnalysisId = value => safeId(value) || (typeof value === 'string' && value.endsWith('_mirrored') && safeId(value.slice(0, -9)));
const numeric = value => (typeof value === 'number' || (typeof value === 'string' && value.trim())) ? Number(value) : NaN;
const recordId = value => Number.isSafeInteger(numeric(value)) && numeric(value) > 0;
const scoreValue = value => Number.isFinite(numeric(value)) && numeric(value) >= 0 && numeric(value) <= 100;
const duration = value => {
    if (typeof value !== 'string' || !/^\d{2,9}:[0-5]\d$/.test(value)) return null;
    const [minutes, seconds] = value.split(':').map(Number);
    return minutes * 60 + seconds;
};
const validAnalysis = analysis => {
    if (!isObject(analysis)) return false;
    if (Object.hasOwn(analysis, 'message')) return isText(analysis.message, 300) && Object.keys(analysis).length === 1;
    const entries = Object.entries(analysis);
    return entries.length > 0 && entries.length <= 33 && entries.every(([key, detail]) => safeAnalysisId(key) && isObject(detail)
        && isText(detail.name) && isText(detail.status)
        && ['currentAngle', 'targetAngle', 'diff'].every(field => detail[field] === undefined
            || (Number.isFinite(numeric(detail[field])) && numeric(detail[field]) >= 0 && numeric(detail[field]) <= 180)));
};
const validJoints = joints => Array.isArray(joints) && joints.length > 0 && joints.length <= 33
    && new Set(joints.map(joint => joint?.id)).size === joints.length
    && joints.every(joint => isObject(joint) && safeId(joint.id) && isText(joint.name)
        && ['p1', 'p2', 'p3'].every(key => Number.isInteger(numeric(joint[key])) && numeric(joint[key]) >= 0 && numeric(joint[key]) <= 32)
        && new Set([numeric(joint.p1), numeric(joint.p2), numeric(joint.p3)]).size === 3
        && Number.isFinite(numeric(joint.target)) && numeric(joint.target) >= 0 && numeric(joint.target) <= 180
        && Number.isFinite(numeric(joint.weight)) && numeric(joint.weight) > 0 && numeric(joint.weight) <= 1
        && (joint.tol === undefined || (Number.isFinite(numeric(joint.tol)) && numeric(joint.tol) >= 0 && numeric(joint.tol) <= 180))
        && (joint.sigma === undefined || (Number.isFinite(numeric(joint.sigma)) && numeric(joint.sigma) > 0)));
// JSON 字段顺序不影响同一报告的幂等判断；数组顺序与字段值仍须完全一致。
const canonicalJson = value => JSON.stringify(value, function(key, item) {
    return isObject(item) ? Object.fromEntries(Object.keys(item).sort().map(field => [field, item[field]])) : item;
});

// 限制实际解码大小，并检查图片格式与尺寸，不把任意 Base64 当作图片保存。
const decodeImage = source => {
    if (typeof source !== 'string' || source.length > 14 * 1024 * 1024) return null;
    const match = source.match(/^(?:data:image\/(jpeg|jpg|png);base64,)?([A-Za-z0-9+/]+={0,2})$/);
    if (!match || match[2].length % 4 !== 0) return null;
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length || buffer.length > 10 * 1024 * 1024 || buffer.toString('base64') !== match[2]) return null;
    let format = '', width = 0, height = 0;
    if (buffer.length >= 45 && buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) {
        let offset = 8, hasHeader = false, hasData = false, hasEnd = false;
        while (offset + 12 <= buffer.length) {
            const length = buffer.readUInt32BE(offset);
            if (length > buffer.length - offset - 12) return null;
            const chunk = buffer.toString('ascii', offset + 4, offset + 8);
            if (!hasHeader && chunk !== 'IHDR') return null;
            if (chunk === 'IHDR') {
                if (hasHeader || length !== 13) return null;
                hasHeader = true;
                width = buffer.readUInt32BE(offset + 8); height = buffer.readUInt32BE(offset + 12);
            } else if (chunk === 'IDAT' && length > 0) hasData = true;
            else if (chunk === 'IEND') {
                if (length !== 0 || offset + 12 !== buffer.length) return null;
                hasEnd = true;
                break;
            }
            offset += length + 12;
        }
        if (!hasHeader || !hasData || !hasEnd) return null;
        format = 'png';
    } else if (buffer.length > 10 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) {
        let offset = 2, hasScan = false;
        while (offset + 4 <= buffer.length) {
            if (buffer[offset++] !== 255) return null;
            while (buffer[offset] === 255) offset++;
            const marker = buffer[offset++];
            if (marker === 217) break;
            if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
            if (offset + 2 > buffer.length) return null;
            const length = buffer.readUInt16BE(offset);
            if (length < 2 || offset + length > buffer.length) return null;
            if (marker === 218) {
                const components = buffer[offset + 2];
                // 合法 JPEG 可在结束标记后携带附加数据，保留完整原字节。
                const scanStart = offset + length;
                const scanEnd = buffer.indexOf(Buffer.from([255,217]), scanStart);
                if (!format || components < 1 || components > 4 || length !== 6 + 2 * components
                    || scanEnd <= scanStart) return null;
                hasScan = true;
                break;
            }
            if ([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)) {
                const components = buffer[offset + 7];
                if (length < 11 || components < 1 || components > 4 || length !== 8 + 3 * components) return null;
                height = buffer.readUInt16BE(offset + 3); width = buffer.readUInt16BE(offset + 5); format = 'jpeg';
            }
            offset += length;
        }
        if (!hasScan) return null;
    }
    if (!format || !width || !height || width * height > 40 * 1024 * 1024) return null;
    if (match[1] && (match[1] === 'jpg' ? 'jpeg' : match[1]) !== format) return null;
    return buffer;
};

// 🟢 获取所有记录
app.get('/api/history', (req, res) => {
    res.json(readData(res));
});

// 🟢 新增一条训练记录 (前端结算时 POST 保存)
app.post('/api/history', (req, res) => {
    const record = req.body;

    // 拦截异常：缺核心字段时阻断，防止把脏数据写进 history.json
    if (!isObject(record)) {
        return res.status(400).json({ success: false, message: '数据接收失败，请检查请求体' });
    }

    const required = ['id', 'nickname', 'mode', 'startTime', 'poseName', 'actualTime', 'effectiveTime', 'score'];
    for (const field of required) {
        if (record[field] === undefined || record[field] === null || record[field] === '') {
            return res.status(400).json({ success: false, message: `字段缺失或为空: ${field}` });
        }
    }

    if (!recordId(record.id) || !isText(record.nickname, 100) || !isText(record.startTime, 100) || !isText(record.poseName)
        || !['训练模式', '考核模式'].includes(record.mode)
        || duration(record.actualTime) === null || duration(record.effectiveTime) === null
        || duration(record.effectiveTime) > duration(record.actualTime)
        || !['score', 'bestScore', 'avgScore'].every(field => record[field] === undefined || scoreValue(record[field]))
        || (record.jointAnalysis !== undefined && !validAnalysis(record.jointAnalysis))
        || (record.poseId !== undefined && !safeId(record.poseId))
        || (record.scoringVersion !== undefined && (typeof record.scoringVersion !== 'string' || !/^[A-Za-z0-9._-]{1,64}$/.test(record.scoringVersion)))
        || (record.startedAt !== undefined && (typeof record.startedAt !== 'string' || !Number.isFinite(Date.parse(record.startedAt))
            || new Date(record.startedAt).toISOString() !== record.startedAt))) {
        return res.status(400).json({ success: false, message: '训练记录字段格式或取值无效' });
    }

    // 类型清洗：数值字段强制转数字，其余按字符串处理
    const cleaned = {
        id: Number(record.id),
        nickname: String(record.nickname),
        mode: String(record.mode),
        startTime: String(record.startTime),
        poseName: String(record.poseName),
        actualTime: String(record.actualTime),
        effectiveTime: String(record.effectiveTime),
        score: Number(record.score),
        bestScore: record.bestScore !== undefined ? Number(record.bestScore) : 0,
        avgScore: record.avgScore !== undefined ? Number(record.avgScore) : 0,
        jointAnalysis: record.jointAnalysis && typeof record.jointAnalysis === 'object'
            ? record.jointAnalysis
            : { message: '未捕捉到有效动作' }
    };
    for (const field of ['poseId', 'scoringVersion', 'startedAt']) {
        if (record[field] !== undefined) cleaned[field] = record[field];
    }

    if (!Number.isFinite(cleaned.id) || !Number.isFinite(cleaned.score)) {
        return res.status(400).json({ success: false, message: 'id 或 score 不是有效数字' });
    }

    let historyData = readData();
    const existing = historyData.find(item => item.id === cleaned.id);
    if (existing) {
        if (canonicalJson(existing) !== canonicalJson(cleaned)) return res.status(409).json({ success: false, message: '记录 ID 已存在且内容不同，原记录未修改' });
        return res.json({ success: true, duplicate: true });
    }
    historyData.push(cleaned);
    writeData(historyData);

    console.log(`📥 成功保存训练记录: [${cleaned.nickname}] ${cleaned.poseName} ${cleaned.mode}`);
    res.json({ success: true });
});

// 🟢 新增/插入一个动作 (图片保存为实体文件，JSON只存清爽的路径)
app.post('/api/poses', (req, res) => {
    const { id, name, imageBase64, joints, symmetric } = req.body || {};

    // 拦截异常：如果没接到数据，立刻阻断，防止存入 undefined
    if (!safeId(id) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(id)
        || !isText(name) || (symmetric !== undefined && typeof symmetric !== 'boolean')) {
        return res.status(400).json({ success: false, message: '数据接收失败，请检查请求体' });
    }

    let poses = readPosesData();
    // Windows 图片路径不区分大小写，拒绝会覆盖其他动作图片的 ID 变体。
    if (Object.keys(poses).some(key => key !== id && key.toLowerCase() === id.toLowerCase())) {
        return res.status(409).json({ success: false, message: '动作 ID 与已有动作仅大小写不同，请使用其他 ID' });
    }
    const sourceJoints = joints === undefined ? (poses[id]?.joints || [
        { id: 'defaultJoint', name: '基础姿态监测', p1: 11, p2: 13, p3: 15, target: 180, weight: 1 }
    ]) : joints;
    const imageBuffer = decodeImage(imageBase64);
    if (!validJoints(sourceJoints) || !imageBuffer) return res.status(400).json({ success: false, message: '动作关节或图片无效（支持不超过 10MB 的 JPEG/PNG）' });

    // 2. 精准定位前端的公共图片文件夹
    // 此时图片将直接存入 D:\PoseProject\PoseProject_github\Stretch_Github\public\images
    const imageFileName = `${id}.jpg`;
    const imageDirectory = path.resolve(__dirname, '../Stretch_Github/public/images');
    const imageSavePath = path.resolve(imageDirectory, imageFileName);
    if (path.dirname(imageSavePath) !== imageDirectory) return res.status(400).json({ success: false, message: '图片路径无效' });
    if (!Object.hasOwn(poses, id) && fs.existsSync(imageSavePath)) {
        return res.status(409).json({ success: false, message: '同名图片已存在，原文件未修改，请使用其他动作 ID' });
    }

    const previousImage = fs.existsSync(imageSavePath) ? fs.readFileSync(imageSavePath) : null;
    let imageWritten = false;
    try {
        // 将真实图片写入前端文件夹中
        replaceFile(imageSavePath, imageBuffer);
        imageWritten = true;

        // 3. 在 JSON 里，我们只存干净的短路径！
        poses[id] = {
            name: name,
            image: `images/${imageFileName}`,
            symmetric: symmetric ?? poses[id]?.symmetric ?? true,
            joints: sourceJoints.map(joint => {
                const cleaned = { id: joint.id, name: joint.name };
                for (const field of ['p1', 'p2', 'p3', 'target', 'weight', 'tol', 'sigma']) {
                    if (joint[field] !== undefined) cleaned[field] = Number(joint[field]);
                }
                return cleaned;
            })
        };

        writePosesData(poses);
        console.log(`📥 成功插入新动作: [${name}], 图片已自动保存为 ${imageFileName}`);
        res.json({ success: true });
    } catch (err) {
        if (imageWritten) {
            try {
                if (previousImage) replaceFile(imageSavePath, previousImage);
                else fs.unlinkSync(imageSavePath);
            } catch (rollbackError) { console.error('图片回退失败，请检查本地文件：', rollbackError.message); }
        }
        console.error("保存图片或数据时出错:", err);
        res.status(500).json({ success: false, message: '后端文件写入失败' });
    }
});

// 🔴 批量删除记录
app.post('/api/history/batch', (req, res) => {
    if (!Array.isArray(req.body?.ids) || !req.body.ids.every(recordId)) return res.status(400).json({ success: false, message: '记录 ID 列表无效' });
    const idsToDelete = req.body.ids.map(Number);
    let historyData = readData();
    historyData = historyData.filter(record => !idsToDelete.includes(record.id));
    writeData(historyData);
    res.json({ success: true, deleted: idsToDelete.filter(id => !historyData.some(record => record.id === id)) });
});

// 🔴 一键清空特定昵称的记录
app.delete('/api/history/all', (req, res) => {
    const { nickname } = req.body || {};
    if (!isText(nickname, 100)) return res.status(400).json({ success: false, message: '请指定有效的用户昵称' });
    let historyData = readData();
    if (nickname) {
        historyData = historyData.filter(record => record.nickname !== nickname);
    }
    writeData(historyData);
    res.json({ success: true, nickname });
});

// 固定路径必须在参数路由前面，避免把 all 当作记录 ID。
app.delete('/api/history/:id', (req, res) => {
    if (!recordId(req.params.id) || !/^\d+$/.test(req.params.id)) return res.status(400).json({ success: false, message: '记录 ID 无效' });
    const idToDelete = Number(req.params.id);
    const historyData = readData().filter(record => record.id !== idToDelete);
    writeData(historyData);
    res.json({ success: true, deleted: [idToDelete] });
});

// 🟢 获取所有动作列表
app.get('/api/poses', (req, res) => {
    res.json(readPosesData(res));
});

// 🔴 删除某个动作
app.delete('/api/poses/:id', (req, res) => {
    const poseId = req.params.id;
    let poses = readPosesData();
    if (safeId(poseId) && Object.hasOwn(poses, poseId)) {
        delete poses[poseId];
        writePosesData(poses);
        console.log(`🗑️ 动作库成功删除了动作 ID: ${poseId}`);
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false, message: '动作不存在' });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 云端服务器已启动 (免备案安全工具版)，监听端口: ${PORT}`);
});

app.use((err, req, res, next) => {
    console.error('接口处理失败：', err.message);
    const status = err.status === 400 || err.status === 413 ? err.status : 500;
    res.status(status).json({ success: false, message: status === 500 ? '本地数据读取或写入失败，原数据未被重置' : '请求内容无效或过大' });
});

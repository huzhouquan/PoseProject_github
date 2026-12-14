<template>
  <aside id="training-settings" class="sidebar" aria-label="训练设置" tabindex="-1">
    <section class="setup-section pose-setup">
      <div class="setup-heading"><span class="step-number">01</span><h2>选择动作</h2><span class="quiet-label">{{ Object.keys(poseData).length }} 个动作</span></div>
      <button class="pose-current" :aria-expanded="showPoses" aria-controls="pose-library" :disabled="locked" @click="emit('toggle-poses')">
        <span class="pose-icon"><AppIcon name="pose"/></span><span><strong>{{ selectedPose?.name || '正在加载动作…' }}</strong><small>{{ locked ? '本次动作已锁定' : '点击切换训练动作' }}</small></span><AppIcon name="chevron" :class="{ rotated: showPoses }"/>
      </button>
      <div v-if="showPoses" id="pose-library" class="pose-library">
        <p v-if="!Object.keys(poseData).length" class="empty-inline" role="status">动作库正在加载，请稍候。</p>
        <button v-for="(pose, id) in poseData" :key="id" class="pose-option" :class="{ selected: activePoseId === id }" :aria-pressed="activePoseId === id" :disabled="locked" @click="selectPose(id, pose.image)">
          <img :src="pose.image" alt="" loading="lazy"/><span>{{ pose.name }}</span><AppIcon v-if="activePoseId === id" name="check"/>
        </button>
      </div>
      <p v-if="posesOffline" class="subtle-notice" role="status">当前使用本地动作库，可继续选择动作。</p>
      <figure v-if="!(isTestMode && locked)" class="pose-reference">
        <img v-if="!imageFailed" :src="currentImagePath" :alt="(selectedPose?.name || '') + '动作参考图'" @error="imageFailed = true"/>
        <div v-else class="reference-failed"><AppIcon name="pose"/><p>参考图暂时无法显示</p></div>
        <figcaption><span>动作参考</span><span>{{ selectedPose?.symmetric === false ? '按图示方向完成' : '支持左右镜像' }}</span><button v-if="!imageFailed" class="text-button reference-open" @click="showReference = true">查看大图</button></figcaption>
      </figure>
      <p v-else class="exam-note"><AppIcon name="shield"/>考核进行中，动作参考已隐藏。</p>
    </section>
    <section class="setup-section mode-setup">
      <div class="setup-heading"><span class="step-number">02</span><h2>选择模式</h2></div>
      <div class="segmented" role="group" aria-label="训练模式选择">
        <button :class="{ selected: !isTestMode }" :aria-pressed="!isTestMode" :disabled="locked" @click="isTestMode && emit('toggle-mode')">训练模式</button>
        <button :class="{ selected: isTestMode }" :aria-pressed="isTestMode" :disabled="locked" @click="!isTestMode && emit('toggle-mode')">考核模式</button>
      </div>
      <p class="mode-description">{{ isTestMode ? '隐藏实时指导，结束后查看完整评分。' : '显示关节连线与动作建议，达标时累计有效时间。' }}</p>
      <p v-if="locked" class="subtle-notice">结束本次训练后可切换动作与模式。</p>
    </section>
    <section class="setup-section start-setup">
      <div class="setup-heading"><span class="step-number">03</span><h2>{{ isTestMode ? '开始考核' : '开始训练' }}</h2></div>
      <p class="start-choice" :title="(selectedPose?.name || '正在加载动作') + ' · ' + (isTestMode ? '考核模式' : '训练模式')"><strong>{{ selectedPose?.name || '正在加载动作' }}</strong><span>{{ isTestMode ? '考核模式' : '训练模式' }}</span></p>
      <button v-if="!locked" class="btn btn-primary start-button" :disabled="!selectedPose" @click="emit('start-camera')"><AppIcon name="play"/>{{ cameraNeedsReload ? '刷新识别资源' : cameraErrorMessage ? '重新连接摄像头' : (isTestMode ? '开始考核' : '开始训练') }}<AppIcon name="arrow"/></button>
      <button v-else class="btn btn-stop start-button" @click="emit('stop-camera')"><AppIcon name="stop"/>{{ isCameraLoading ? '取消连接' : '结束并查看报告' }}</button>
      <p class="start-hint">{{ visionStatus.phase === 'idle' ? '开始后需要允许摄像头访问。' : visionStatus.description + ' ' + visionStatus.timeNote }}</p>
    </section>
    <details class="advanced-settings">
      <summary><AppIcon name="settings"/>高级设置<AppIcon name="chevron"/></summary>
      <div class="advanced-body">
        <h3 class="setting-label">识别精度</h3>
        <div class="segmented" role="group" aria-label="识别精度"><button v-for="q in qualityOptions" :key="q.value" :class="{ selected: modelComplexity === q.value }" :aria-pressed="modelComplexity === q.value" @click="emit('update-quality', q.value)">{{ q.label }}</button></div>
        <p class="start-hint">精准模式需要更多设备性能。</p>
        <label class="danmaku-setting"><span>弹幕播报<small>{{ isDanmakuEnabled ? '已开启' : '已关闭' }}</small></span><input type="checkbox" role="switch" aria-label="弹幕播报" aria-describedby="danmaku-hint" :checked="isDanmakuEnabled" @change="emit('update-danmaku', $event.target.checked)"/></label>
        <p id="danmaku-hint" class="start-hint">每30秒的鼓励弹幕与提示音，可在训练中随时开关。</p>
        <button class="btn btn-secondary voice-button" :aria-pressed="isVoiceControlEnabled" :disabled="speechLocalState === 'downloading'" @click="emit('toggle-mic')"><AppIcon name="mic"/>{{ isVoiceControlEnabled ? '关闭语音控制' : '开启语音控制' }}</button>
        <p class="speech-status" role="status" :data-state="speechState">{{ speechMessage }}</p>
        <template v-if="speechLocalState === 'downloadable' || speechLocalState === 'downloading'">
          <button class="text-button" :disabled="speechLocalState === 'downloading'" @click="emit('install-local-speech')">{{ speechLocalState === 'downloading' ? '中文语音包下载中…' : '下载中文离线语音（免费）' }}</button>
          <p class="start-hint">{{ speechCompatibility ? '首次开启需加载本站中文模型（约 32 MB）；识别免费，声音仅在本机处理。' : '首次需下载浏览器语言包；之后在本机识别，无需在线语音服务。' }}</p>
        </template>
        <p v-else-if="speechLocalState === 'available'" class="start-hint">{{ speechCompatibility ? '本机中文指令模型已就绪，声音不会上传。' : '中文离线语音已就绪，开启后优先在本机识别。' }}</p>
      </div>
    </details>
    <div class="sidebar-foot"><AppIcon name="shield"/><p>个人技术演示 · 不提供医疗诊断<br/><button class="text-button" @click="emit('open-disclaimer')">使用须知与安全提示</button></p></div>
  </aside>
  <ModalFrame :show="showReference && !(isTestMode && locked)" :title="(selectedPose?.name || '动作') + '参考图'" :width="740" @update:show="showReference = $event">
    <img class="reference-large" :src="currentImagePath" :alt="(selectedPose?.name || '') + '动作参考图'"/>
    <p class="reference-caption">{{ selectedPose?.symmetric === false ? '按图示方向完成。' : '支持左右镜像。' }}</p>
    <template #footer><button class="btn btn-secondary" @click="showReference = false">返回训练设置</button></template>
  </ModalFrame>
</template>
<script setup>
import { computed, ref, watch } from 'vue';
import AppIcon from '../ui/AppIcon.vue';
import ModalFrame from '../ui/ModalFrame.vue';
const props = defineProps({ isTestMode: Boolean, sessionActive: Boolean, cameraRunning: Boolean, isCameraLoading: Boolean, cameraNeedsReload: Boolean, cameraErrorMessage: String, visionStatus: { type: Object, default: () => ({ phase: 'idle' }) }, isVoiceControlEnabled: Boolean, isDanmakuEnabled: Boolean, speechState: String, speechMessage: String, speechLocalState: String, speechCompatibility: Boolean, poseData: { type: Object, default: () => ({}) }, activePoseId: String, currentImagePath: String, showPoses: Boolean, modelComplexity: Number, posesOffline: Boolean });
const emit = defineEmits(['reference-open-change', 'open-disclaimer', 'toggle-mode', 'start-camera', 'stop-camera', 'toggle-mic', 'install-local-speech', 'update-danmaku', 'toggle-poses', 'select-pose', 'update-quality']);
const selectedPose = computed(() => props.poseData[props.activePoseId]);
const locked = computed(() => props.sessionActive || props.cameraRunning || props.isCameraLoading);
const imageFailed = ref(false);
const showReference = ref(false);
watch(showReference, show => emit('reference-open-change', show));
watch(() => props.isTestMode && locked.value, hidden => { if (hidden) showReference.value = false; });
watch(() => props.currentImagePath, () => { imageFailed.value = false; });
const selectPose = (id, image) => { if (!locked.value) { emit('select-pose', id, image); emit('toggle-poses'); } };
const qualityOptions = [{ value: 0, label: '流畅' }, { value: 1, label: '均衡' }, { value: 2, label: '精准' }];
</script>
<style scoped>
.danmaku-setting { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; margin-top: 14px; font-size: 12px; font-weight: 600; cursor: pointer; }.danmaku-setting small { margin-left: 8px; font-size: 12px; font-weight: 400; color: var(--text-2); }.danmaku-setting input { appearance: none; width: 40px; height: 24px; border: 1px solid var(--border-strong); border-radius: 12px; background: var(--surface-3); cursor: pointer; flex-shrink: 0; }.danmaku-setting input::before { content: ''; display: block; width: 16px; height: 16px; margin: 3px; border-radius: 50%; background: var(--text-3); }.danmaku-setting input:checked { background: var(--accent); border-color: var(--accent); }.danmaku-setting input:checked::before { background: #fff; transform: translateX(16px); }
.sidebar { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); align-self: start; min-width: 0; }
.setup-section { padding: 22px; border-bottom: 1px solid var(--border); }
.setup-heading { display: flex; align-items: center; gap: 9px; margin-bottom: 14px; }
.setup-heading h2 { font-size: 14px; font-weight: 700; }
.step-number { font-family: var(--font-data); font-size: 11px; color: var(--accent); font-weight: 700; }
.quiet-label { margin-left: auto; color: var(--text-3); font-size: 11px; }
.pose-current { display: flex; align-items: center; gap: 11px; text-align: left; width: 100%; padding: 10px 12px; border: 1px solid var(--border-strong); background: var(--surface); border-radius: 9px; }
.pose-current > .app-icon:last-child { margin-left: auto; width: 16px; }
.pose-current strong { display: block; font-weight: 700; font-size: 14px; }.pose-current small { display: block; color: var(--text-3); font-size: 11px; margin-top: 2px; }
.pose-icon { color: var(--accent); background: var(--accent-soft); border-radius: 7px; padding: 8px; }.rotated { transform: rotate(180deg); }
.pose-library { display: grid; gap: 5px; margin-top: 9px; }.pose-option { display: flex; gap: 10px; align-items: center; min-height: 52px; text-align: left; padding: 5px 9px; border: 1px solid transparent; background: var(--surface-2); border-radius: 7px; font-size: 13px; }.pose-option img { width: 36px; height: 42px; object-fit: contain; background: white; border-radius: 4px; }.pose-option .app-icon { margin-left: auto; width: 16px; }.pose-option.selected { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-hover); }
.pose-reference { margin-top: 14px; border: 1px solid var(--border); border-radius: 9px; overflow: hidden; background: #fff; }.pose-reference img { display: block; width: 100%; height: 176px; object-fit: contain; padding: 8px; }.pose-reference figcaption { display: flex; justify-content: space-between; gap: 4px; padding: 8px 11px; border-top: 1px solid var(--border); font-size: 10px; color: var(--text-2); background: var(--surface-2); }
.reference-failed { min-height: 130px; display: grid; place-content: center; text-align: center; gap: 8px; color: var(--text-3); font-size: 12px; }.reference-failed svg { margin: auto; }
.mode-description { color: var(--text-2); font-size: 12px; line-height: 1.7; margin-top: 10px; min-height: 40px; }.exam-note { display: flex; gap: 8px; color: var(--text-2); font-size: 12px; padding-top: 18px; }.start-button { min-height: 48px; justify-content: center; }.start-button .app-icon:last-child { margin-left: auto; }.start-button .app-icon:first-child { width: 17px; }.start-hint { font-size: 11px; color: var(--text-3); margin-top: 8px; line-height: 1.7; }.subtle-notice { margin-top: 10px; font-size: 11px; color: var(--text-2); }
.advanced-settings summary { list-style: none; display: flex; align-items: center; min-height: 52px; padding: 12px 22px; gap: 10px; font-size: 12px; font-weight: 600; cursor: pointer; }.advanced-settings summary::-webkit-details-marker { display: none; }.advanced-settings summary .app-icon { width: 17px; }.advanced-settings summary .app-icon:last-child { margin-left: auto; }.advanced-settings[open] summary .app-icon:last-child { transform: rotate(180deg); }.advanced-body { padding: 0 22px 18px; }.setting-label { font-size: 12px; margin-bottom: 8px; font-weight: 600; }.voice-button { margin-top: 14px; font-size: 12px; }.sidebar-foot { border-top: 1px solid var(--border); display: flex; gap: 9px; padding: 16px 22px; color: var(--text-3); font-size: 10px; line-height: 1.8; }.sidebar-foot .app-icon { width: 15px; height: 18px; }.sidebar-foot .text-button { font-size: 10px; min-height: 30px; padding: 0; }
@media (max-width: 700px) { .setup-section { padding: 18px; }.pose-setup .pose-reference { display: flex; align-items: center; }.pose-reference img { width: 95px; height: 100px; }.pose-reference figcaption { flex: 1; flex-direction: column; gap: 7px; border-top: 0; padding: 14px; background: #fff; font-size: 12px; }.mode-description { min-height: 0; }.start-setup { position: sticky; bottom: 0; z-index: 8; background: var(--surface); padding-bottom: max(18px, env(safe-area-inset-bottom)); }.start-setup .setup-heading { display: none; }.sidebar-foot { font-size: 11px; } }
</style>
<style scoped>
.sidebar { scroll-margin-top: 16px; }.reference-open { font-size: 12px; color: var(--accent); padding: 0 4px; }.reference-large { display: block; width: 100%; max-height: 60dvh; object-fit: contain; background: #fff; }.reference-caption { margin-top: 12px; color: var(--text-2); font-size: 13px; }.start-choice { display: none; }.speech-status { margin-top: 10px; color: var(--text-2); font-size: 12px; line-height: 1.7; }.speech-status[data-state="failed"] { color: var(--danger); }
@media (max-width: 700px) { .start-choice { display: flex; align-items: center; gap: 12px; justify-content: space-between; margin-bottom: 7px; font-size: 12px; }.start-choice strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.start-choice span { flex: none; color: var(--text-2); }.pose-reference figcaption { font-size: 12px; }.reference-open { align-self: flex-start; min-height: 44px; }.mode-description, .subtle-notice, .pose-current small, .quiet-label, .start-setup .start-hint, .sidebar-foot, .sidebar-foot .text-button { font-size: 12px; }.pose-reference img { width: 112px; height: 132px; }.start-setup .start-hint { text-align: left; }.start-setup { padding-bottom: max(12px, env(safe-area-inset-bottom)); } }
</style>

<style scoped>
@media (min-width: 701px) and (max-height: 820px) { .setup-section { padding: 15px 18px; }.setup-heading { margin-bottom: 10px; }.pose-reference img { height: 100px; }.pose-reference figcaption { padding: 6px 10px; }.mode-description { margin-top: 7px; min-height: 0; }.advanced-settings summary { padding: 10px 18px; }.sidebar-foot { padding: 12px 18px; } }
@media (max-width: 700px) { .start-setup { position: fixed; bottom: 0; left: 0; right: 0; border-top: 1px solid var(--border-strong); padding: 12px 16px max(10px, env(safe-area-inset-bottom)); box-shadow: 0 -4px 20px #2036380a; }.start-setup .start-hint { text-align: center; margin-top: 5px; font-size: 12px; }.sidebar-foot .text-button { min-height: 44px; font-size: 12px; } }
</style>

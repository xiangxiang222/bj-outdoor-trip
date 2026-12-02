<template>
  <div class="activity-page">
    <div class="activity-intro">
      <header class="activity-heading">
        <div class="heading-copy">
          <span class="activity-city"><TravelIcon name="pin" />北京 · 同城相遇</span>
          <h1><span>把喜欢的事，</span><span>约在一起</span></h1>
          <button type="button" class="publish-action" @click="goPublish"><TravelIcon name="plus" />发起活动</button>
        </div>
        <img class="invitation-art" :src="ticketArt" alt="" />
      </header>
      <nav class="activity-kinds" aria-label="选择活动类型">
        <button type="button" :aria-pressed="!kind" @click="setKind('')"><span class="kind-icon"><TravelIcon name="compass" /></span>全部类型</button>
        <button v-for="item in kinds" :key="item.key" type="button" :data-kind="item.slug" :aria-pressed="kind === item.key" @click="setKind(kind === item.key ? '' : item.key)">
          <span class="kind-icon"><TravelIcon :name="item.icon" /></span>{{ item.label }}
        </button>
      </nav>
    </div>

    <section class="activity-discover" aria-label="发现同城活动">
      <div class="discovery-filters">
        <div class="discovery-tools">
          <label class="activity-search"><TravelIcon name="search" /><input v-model="query" type="search" aria-label="搜索活动" placeholder="搜索活动、地点或发起人" /></label>
          <button class="activity-filter-toggle" type="button" :class="{ on: filterOpen || extraCount }" :aria-expanded="filterOpen" aria-controls="activity-more-filters" @click="filterOpen = !filterOpen">
            <TravelIcon name="filter" />筛选<span v-if="extraCount" class="filter-count">{{ extraCount }}</span>
          </button>
        </div>
        <div class="filter-line">
          <span class="filter-label">空闲时间</span>
          <div class="time-options" role="group" aria-label="活动时间">
            <button v-for="period in periods" :key="period.key" type="button" :aria-pressed="time === period.key" @click="time = period.key">{{ period.label }}</button>
          </div>
        </div>
        <div v-if="filterOpen" id="activity-more-filters" class="activity-more-filters">
          <label><span class="filter-label">所在城区</span><select v-model="city" aria-label="所在城区"><option value="">不限城区</option><option v-for="name in cities" :key="name" :value="name">{{ name }}</option></select></label>
          <button type="button" class="check-filter" :aria-pressed="availableOnly" @click="availableOnly = !availableOnly"><i>{{ availableOnly ? '✓' : '' }}</i>有余位</button>
          <div class="budget-options" role="group" aria-label="人均报名费">
            <span class="filter-label">人均报名费</span>
            <button v-for="budget in budgets" :key="budget.label" type="button" :aria-pressed="budgetMax === budget.max" @click="budgetMax = budget.max">{{ budget.label }}</button>
          </div>
        </div>
      </div>

      <aside v-if="selectedKind" class="activity-theme">
        <div><b>{{ selectedKind.title }}</b><p>{{ selectedKind.notice || selectedKind.description }}</p></div>
        <button type="button" @click="goPublish">{{ selectedKind.publishLabel }}<TravelIcon name="chevron" /></button>
      </aside>
      <div class="results-tools">
        <div class="results-summary">
          <h2>近期活动</h2>
          <span class="activity-result-count" aria-live="polite">{{ loading && !loaded ? '正在加载' : loaded ? list.length + ' 场可参与' : '' }}</span>
          <span v-if="time === 'evening'" class="period-hint">周一至周五 18:00 起</span>
          <span v-if="!filterOpen && extraCount" class="period-hint">{{ [city, budgetLabel, availableOnly ? '有余位' : ''].filter(Boolean).join(' · ') }}</span>
          <button v-if="hasFilters" type="button" class="clear-link" @click="clearFilters()">清空筛选 ×</button>
        </div>
        <label class="activity-sort"><select v-model="sort" aria-label="活动排序"><option value="soon">即将开始</option><option value="filling">快满员</option><option value="new">最新发布</option></select></label>
      </div>

      <div v-if="error" class="activity-error" role="alert">
        <div><b>{{ loaded ? '活动暂时未能刷新' : '活动加载失败' }}</b><p>{{ loaded ? '保留上次内容，你可以稍后再试。' : '请检查网络，再试一次。' }}</p></div>
        <button type="button" :disabled="loading" @click="loadActivities">{{ loading ? '重试中…' : '重新加载' }}</button>
      </div>
      <LoadRow v-if="loading && !loaded" />
      <div v-if="list.length" class="activity-list">
        <router-link v-for="item in list" :key="item.id" :to="'/m/schedule/' + item.id" class="activity-card">
          <div class="activity-card-body">
            <div class="activity-card-cover" :data-kind="item.kind?.slug">
              <TravelIcon :name="item.kind?.icon || 'calendar'" />
              <img v-if="item.cover && !failedCovers.has(item.cover)" :src="item.cover" alt="" loading="lazy" @error="failedCovers.add(item.cover)" />
            </div>
            <div class="activity-card-info">
              <div class="card-top">
                <span class="card-kind" :data-kind="item.kind?.slug">{{ item.kind?.label || '同城活动' }}</span>
                <span class="activity-card-price"><template v-if="item.facts.free">免费</template><template v-else>¥{{ item.facts.price }}<small>/人</small></template></span>
              </div>
              <h3>{{ item.title }}</h3>
              <p class="card-fact"><TravelIcon name="clock" /><span>{{ item.facts.dateLabel }} {{ item.facts.timeLabel }}</span></p>
              <p class="card-fact"><TravelIcon name="pin" /><span>{{ item.place || '地点待确认' }}</span></p>
            </div>
          </div>
          <div class="card-footer">
            <span class="card-host"><TravelIcon name="people" />{{ item.host || '活动发起人' }}</span>
            <div class="card-status"><span>{{ item.facts.phase }}</span><span v-if="item.facts.capacity">{{ item.facts.capacity }}</span><span v-if="item.private">口令加入</span></div>
          </div>
        </router-link>
      </div>
      <div v-else-if="loaded && !error" class="activity-empty">
        <TravelIcon :name="upcoming.length ? 'search' : 'calendar'" />
        <div><h3>{{ upcoming.length ? '没有符合条件的活动' : '暂时没有新活动' }}</h3><p>{{ upcoming.length ? '可以换个时间，或清空筛选再看看。' : '发起一场活动，约大家在北京见面。' }}</p></div>
        <button v-if="upcoming.length" type="button" @click="clearFilters()">查看全部活动</button>
        <button v-else type="button" @click="goPublish">发起我的活动</button>
      </div>
    </section>
    <router-link class="activity-wish-entry" to="/m/wishes"><TravelIcon name="heart" /><b>意思意思</b><span>发起分工清单，邀朋友一起张罗。</span><TravelIcon name="chevron" /></router-link>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import http from '@/api/http';
import { useUserStore } from '@/stores/user';
import { ACTIVITY_KINDS, activityKindOf, activityRows, activityFacts } from '@/utils/activityKind';
import { coverOf, hostName } from '@/utils/feedCard';
import LoadRow from '@/components/LoadRow.vue';
import TravelIcon from '@/components/TravelIcon.vue';
import ticketArt from '../../../../miniprogram/pages/activities/icons/meetup-tickets.svg?inline';

const router = useRouter();
const route = useRoute();
const store = useUserStore();
const kinds = ACTIVITY_KINDS;
const periods = [
  { key: '', label: '全部时间' }, { key: 'today', label: '今天' },
  { key: 'evening', label: '工作日晚间' }, { key: 'weekend', label: '本周末' }, { key: 'week', label: '本周' },
];
const rows = ref([]);
const kind = ref('');
const query = ref('');
const time = ref('');
const city = ref('');
const sort = ref('soon');
const budgets = [
  { max: null, label: '不限预算' }, { max: 0, label: '只看免费' }, { max: 30, label: '30 元以内' },
  { max: 50, label: '50 元以内' }, { max: 100, label: '100 元以内' },
];
const budgetMax = ref(null);
const budgetLabel = computed(() => budgetMax.value === null ? '' : budgets.find((item) => item.max === budgetMax.value)?.label);
const availableOnly = ref(false);
const filterOpen = ref(false);
const loaded = ref(false);
const loading = ref(false);
const error = ref(false);
const clock = ref(new Date());
const failedCovers = reactive(new Set());
const selectedKind = computed(() => kinds.find((item) => item.key === kind.value));
const list = computed(() => {
  const filters = { kind: kind.value, query: query.value, time: time.value, city: city.value, sort: sort.value, budgetMax: budgetMax.value, availableOnly: availableOnly.value };
  return activityRows(rows.value, filters, clock.value).map((row) => {
    const facts = activityFacts(row, clock.value);
    return {
      id: row.id, title: row.route?.title || row.title, private: row.private, host: hostName(row),
      facts, kind: activityKindOf(row), cover: coverOf(row), place: [...new Set([row.city, facts.place].filter(Boolean))].join(' · '),
    };
  });
});
const upcoming = computed(() => activityRows(rows.value, {}, clock.value));
const cities = computed(() => [...new Set([...upcoming.value.map((row) => row.city), city.value].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')));
const extraCount = computed(() => Number(!!city.value) + Number(budgetMax.value !== null) + Number(availableOnly.value));
const hasFilters = computed(() => !!(kind.value || query.value.trim() || time.value || extraCount.value || sort.value !== 'soon'));
let disposed = false;
let tick;

watch(() => route.query.kind, (value) => {
  kind.value = kinds.some((item) => item.key === value) ? value : '';
}, { immediate: true });

function setKind(value) {
  kind.value = value;
  const next = { ...route.query };
  if (value) next.kind = value;
  else delete next.kind;
  router.replace({ path: route.path, query: next });
}
function clearFilters() {
  setKind('');
  query.value = '';
  time.value = '';
  city.value = '';
  sort.value = 'soon';
  budgetMax.value = null;
  availableOnly.value = false;
}
function goPublish() {
  const path = '/m/publish?channel=activity' + (kind.value ? '&kind=' + encodeURIComponent(kind.value) : '');
  if (store.token) router.push(path);
  else router.push({ path: '/m/login', query: { redirect: path } });
}
async function loadActivities() {
  if (loading.value || disposed) return;
  loading.value = true;
  error.value = false;
  try {
    const response = await http.get('/schedules', { params: { channel: 'activity' } });
    if (disposed) return;
    if (!Array.isArray(response.data)) throw new Error('Invalid activity list');
    rows.value = response.data;
    clock.value = new Date();
    loaded.value = true;
  } catch {
    if (!disposed) error.value = true;
  } finally {
    if (!disposed) loading.value = false;
  }
}
onMounted(() => {
  loadActivities();
  tick = window.setInterval(() => { clock.value = new Date(); }, 30000);
});
onUnmounted(() => {
  disposed = true;
  window.clearInterval(tick);
});
</script>

<style scoped src="./activities.css"></style>

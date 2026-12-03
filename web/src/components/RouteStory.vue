<template>
  <div v-if="groups.length" class="route-story" :class="{ illustrated }">
    <template v-for="(group, i) in groups" :key="i">
      <div v-if="group.type === 'stop'" class="story-stop">
        <h3>{{ group.title }}</h3>
        <p class="story-text">{{ group.body }}</p>
      </div>
      <p v-else-if="group.type === 'text'" class="story-text">
        <template v-for="(line, j) in linkedLines(group.body)" :key="j">
          <br v-if="j" />
          <a v-if="line.url" :href="line.url" target="_blank" rel="noopener noreferrer">{{ line.text }}</a>
          <template v-else>{{ line.text }}</template>
        </template>
      </p>
      <div v-else-if="group.items.length > 1" class="story-film">
        <figure v-for="(block, j) in group.items" :key="block.url + j" class="story-fig">
          <img :src="block.url" :alt="block.caption || ''" loading="lazy" @click="$emit('preview', block.url)" />
          <figcaption v-if="block.caption">{{ block.caption }}</figcaption>
        </figure>
      </div>
      <figure v-else class="story-fig">
        <img :src="group.items[0].url" :alt="group.items[0].caption || ''" loading="lazy" @click="$emit('preview', group.items[0].url)" />
        <figcaption v-if="group.items[0].caption">{{ group.items[0].caption }}</figcaption>
      </figure>
    </template>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { groupStoryBlocks } from "@/utils/story";

const props = defineProps({
  blocks: { type: Array, default: () => [] },
  illustrated: { type: Boolean, default: false },
});
defineEmits(["preview"]);

const groups = computed(() => groupStoryBlocks(props.blocks));

// In editorial source lists the citation title and its URL occupy adjacent lines.
function linkedLines(body) {
  const lines = String(body).split(/\r?\n/);
  const out = [];
  for (const line of lines) {
    const url = line.trim();
    if (/^https?:\/\/[^\s<>]+$/i.test(url)) {
      const title = out[out.length - 1];
      if (title && !title.url && title.text.trim()) title.url = url;
      else out.push({ text: url, url });
    } else {
      out.push({ text: line });
    }
  }
  return out;
}
</script>

<style scoped>
.route-story { display: flex; flex-direction: column; gap: 12px; }
.story-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.7; }
.story-text a { color: var(--thu); text-decoration: underline; text-underline-offset: 0.15em; }
.story-fig { margin: 0; }
.story-fig img {
  width: 100%;
  height: 200px;
  object-fit: cover;
  border-radius: 12px;
  display: block;
  cursor: zoom-in;
}
.story-fig figcaption {
  margin-top: 6px;
  font-size: calc(12px * var(--ui-scale));
  color: var(--muted);
}
.story-film {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  padding-bottom: 2px;
  scrollbar-width: none;
}
.story-film::-webkit-scrollbar { display: none; }
.story-film .story-fig {
  flex: 0 0 78%;
  scroll-snap-align: start;
}
.story-film .story-fig img { height: 168px; }
.illustrated { gap: 16px; }
.illustrated .story-fig img { height: auto; aspect-ratio: 4 / 3; }
.illustrated .story-film .story-fig { flex-basis: 88%; }
.story-stop { margin-top: 6px; }
.story-stop h3 { margin: 0 0 6px; font-size: calc(16px * var(--ui-scale)); color: var(--thu); }
</style>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from '@lucide/vue'
import {
  categoryLabels,
  formatCents,
  formatDate,
  intervalLabels,
  type Transaction,
} from '@/lib/transactions'

const props = defineProps<{ transaction: Transaction; swiped: boolean }>()
const emit = defineEmits<{ edit: []; delete: []; swipe: [open: boolean] }>()

const revealWidth = 88
const offset = ref(0)
const dragging = ref(false)
let start: { x: number; y: number; base: number } | null = null
let horizontal: boolean | null = null
let moved = false

const t = computed(() => props.transaction)
const sign = computed(() => (t.value.type === 'income' ? '+' : '−'))
const details = computed(() => {
  const category = categoryLabels[t.value.type][t.value.category] ?? 'Sonstiges'
  const date = formatDate(t.value.startDate)
  if (t.value.interval === 'once') return `${category} · ${date}`
  if (t.value.interval === 'installment') return `${category} · ${t.value.installmentMonths} Raten ab ${date}`
  const end = t.value.endDate ? ` bis ${formatDate(t.value.endDate)}` : ''
  return `${category} · ${intervalLabels[t.value.interval]} ab ${date}${end}`
})
const translate = computed(() => (dragging.value ? offset.value : props.swiped ? -revealWidth : 0))

// Swiping is only used for touch input; mouse and pen use the hover buttons.
function onPointerDown(event: PointerEvent) {
  if (event.pointerType !== 'touch') return
  start = { x: event.clientX, y: event.clientY, base: props.swiped ? -revealWidth : 0 }
  horizontal = null
  moved = false
}
function onPointerMove(event: PointerEvent) {
  if (!start) return
  const dx = event.clientX - start.x
  const dy = event.clientY - start.y
  if (horizontal === null && Math.hypot(dx, dy) > 8) horizontal = Math.abs(dx) > Math.abs(dy)
  if (!horizontal) return
  if (!moved) (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  moved = true
  dragging.value = true
  offset.value = Math.min(0, Math.max(-revealWidth * 1.3, start.base + dx))
}
function onPointerEnd() {
  if (!start) return
  if (dragging.value) emit('swipe', offset.value < -revealWidth / 2)
  dragging.value = false
  start = null
}
function onClick() {
  if (moved) {
    moved = false
    return
  }
  if (props.swiped) emit('swipe', false)
  else emit('edit')
}
</script>

<template>
  <li class="item" :class="{ swiped }">
    <button
      class="swipe-delete"
      type="button"
      :tabindex="swiped ? 0 : -1"
      :aria-hidden="!swiped"
      @click="emit('delete')"
    >
      <Trash2 class="size-5" />
      Löschen
    </button>
    <div
      class="content"
      :class="{ dragging }"
      :style="{ transform: `translateX(${translate}px)` }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerEnd"
      @pointercancel="onPointerEnd"
      @click="onClick"
    >
      <span class="badge" :data-type="t.type" aria-hidden="true">
        <ArrowDownLeft v-if="t.type === 'income'" class="size-4" />
        <ArrowUpRight v-else class="size-4" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="truncate font-medium">{{ t.name }}</p>
        <p class="truncate text-sm text-muted-foreground">{{ details }}</p>
      </div>
      <p class="amount" :data-type="t.type">
        <span class="sr-only">{{ t.type === 'income' ? 'Einnahme' : 'Ausgabe' }}</span>
        {{ sign }}{{ formatCents(t.amountCents) }}
      </p>
      <div class="actions">
        <button type="button" :aria-label="`${t.name} bearbeiten`" @click.stop="emit('edit')">
          <Pencil class="size-4" />
        </button>
        <button type="button" class="danger" :aria-label="`${t.name} löschen`" @click.stop="emit('delete')">
          <Trash2 class="size-4" />
        </button>
      </div>
    </div>
  </li>
</template>

<style scoped>
.item {
  position: relative;
  overflow: hidden;
  border-radius: 1rem;
}

.content {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.875rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--border);
  border-radius: inherit;
  background: var(--card);
  cursor: pointer;
  touch-action: pan-y;
  user-select: none;
  transition: transform 0.2s ease, background-color 0.2s;
}

.content.dragging {
  transition: none;
}

.content:hover {
  background: color-mix(in srgb, var(--card) 85%, var(--accent));
}

.badge {
  display: grid;
  flex: none;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 0.75rem;
}

.badge[data-type='income'],
.amount[data-type='income'] {
  color: var(--income-foreground);
}

.badge[data-type='expense'],
.amount[data-type='expense'] {
  color: var(--expense-foreground);
}

.badge[data-type] {
  background: color-mix(in srgb, currentColor 14%, transparent);
}

.amount {
  flex: none;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.actions {
  display: flex;
  gap: 0.25rem;
  opacity: 0;
  transition: opacity 0.15s;
}

.content:hover .actions,
.content:focus-within .actions {
  opacity: 1;
}

.actions button {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: 0.5rem;
  color: var(--muted-foreground);
  transition: background-color 0.15s, color 0.15s;
}

.actions button:hover {
  color: var(--foreground);
  background: var(--accent);
}

.actions button.danger:hover {
  color: var(--expense-foreground);
}

.swipe-delete {
  position: absolute;
  inset: 0 0 0 auto;
  display: none;
  width: 88px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.125rem;
  color: #fff;
  font-size: 0.75rem;
  font-weight: 600;
  background: var(--destructive);
}

/* Touch devices: no hover buttons, swipe left to delete and tap to edit. */
@media (hover: none) {
  .actions {
    display: none;
  }

  .swipe-delete {
    display: flex;
  }
}
</style>

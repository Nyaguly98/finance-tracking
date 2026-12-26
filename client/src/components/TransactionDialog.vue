<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { AppDialog } from '@/components/ui/dialog'
import {
  ApiError,
  categoryLabels,
  centsToInput,
  createTransaction,
  formatCents,
  intervalLabels,
  lastInstallmentMonth,
  parseAmount,
  today,
  updateTransaction,
  type Interval,
  type Transaction,
  type TransactionInput,
  type TransactionType,
} from '@/lib/transactions'

const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ transaction?: Transaction | null }>()
const emit = defineEmits<{ saved: [transaction: Transaction] }>()

const form = reactive({
  type: 'expense' as TransactionType,
  name: '',
  amount: '',
  interval: 'once' as Interval,
  startDate: today(),
  endDate: '',
  installmentMonths: '',
  totalAmount: '',
  category: 'other',
  note: '',
})
const error = ref('')
const saving = ref(false)

const editing = computed(() => Boolean(props.transaction))
const recurring = computed(() => form.interval !== 'once' && form.interval !== 'installment')
const installment = computed(() => form.interval === 'installment')
const categories = computed(() => Object.entries(categoryLabels[form.type]))

const installmentSummary = computed(() => {
  const rate = parseAmount(form.amount)
  const months = Number(form.installmentMonths)
  if (!installment.value || !rate || !Number.isInteger(months) || months < 2 || !form.startDate) return ''
  return `${months} Raten à ${formatCents(rate)} = ${formatCents(rate * months)} · letzte Rate im ${lastInstallmentMonth(form.startDate, months)}`
})

watch(open, (isOpen) => {
  if (!isOpen) return
  const t = props.transaction
  Object.assign(form, t
    ? {
        type: t.type,
        name: t.name,
        amount: centsToInput(t.amountCents),
        interval: t.interval,
        startDate: t.startDate,
        endDate: t.endDate ?? '',
        installmentMonths: t.installmentMonths?.toString() ?? '',
        totalAmount: centsToInput(t.totalAmountCents),
        category: t.category,
        note: t.note ?? '',
      }
    : {
        type: 'expense', name: '', amount: '', interval: 'once', startDate: today(), endDate: '',
        installmentMonths: '', totalAmount: '', category: 'other', note: '',
      })
  error.value = ''
})

watch(() => form.type, (type) => {
  if (!(form.category in categoryLabels[type])) form.category = 'other'
})

function validate(): TransactionInput | string {
  const name = form.name.trim()
  const amountCents = parseAmount(form.amount)
  if (!name) return 'Bitte gib einen Namen an.'
  if (!amountCents) return 'Bitte gib einen gültigen Betrag größer als 0 an, z. B. 12,99.'
  if (!form.startDate) return 'Bitte gib ein Datum an.'
  const input: TransactionInput = {
    type: form.type, name, amountCents, interval: form.interval, startDate: form.startDate,
    endDate: null, installmentMonths: null, totalAmountCents: null,
    category: form.category, note: form.note.trim() || null,
  }
  if (recurring.value && form.endDate) {
    if (form.endDate < form.startDate) return 'Das Enddatum darf nicht vor dem Startdatum liegen.'
    input.endDate = form.endDate
  }
  if (installment.value) {
    const months = Number(form.installmentMonths)
    if (!Number.isInteger(months) || months < 2 || months > 600) return 'Bitte gib 2 bis 600 Monate für die Ratenzahlung an.'
    input.installmentMonths = months
    if (form.totalAmount.trim()) {
      const total = parseAmount(form.totalAmount)
      if (!total) return 'Bitte gib eine gültige Gesamtsumme an oder lass das Feld leer.'
      input.totalAmountCents = total
    }
  }
  return input
}

async function submit() {
  const input = validate()
  if (typeof input === 'string') {
    error.value = input
    return
  }
  saving.value = true
  error.value = ''
  try {
    const saved = props.transaction
      ? await updateTransaction(props.transaction.id, input)
      : await createTransaction(input)
    emit('saved', saved)
    open.value = false
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Speichern fehlgeschlagen. Bitte versuche es erneut.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="editing ? 'Eintrag bearbeiten' : 'Neuer Eintrag'">
    <form class="grid gap-4" novalidate @submit.prevent="submit">
      <fieldset class="type-toggle">
        <legend class="sr-only">Art des Eintrags</legend>
        <label :class="{ active: form.type === 'expense' }" data-type="expense">
          <input v-model="form.type" class="sr-only" type="radio" name="type" value="expense" />
          Ausgabe
        </label>
        <label :class="{ active: form.type === 'income' }" data-type="income">
          <input v-model="form.type" class="sr-only" type="radio" name="type" value="income" />
          Einnahme
        </label>
      </fieldset>

      <div class="flex gap-3">
        <label class="field min-w-0 flex-1">
          <span>Name</span>
          <input
            v-model="form.name"
            class="field-surface"
            type="text"
            maxlength="120"
            placeholder="z. B. Spotify"
            required
          />
        </label>
        <label class="field w-32 shrink-0 sm:w-36">
          <span>{{ installment ? 'Monatsrate' : 'Betrag' }}</span>
          <span class="field-surface amount">
            <input v-model="form.amount" type="text" inputmode="decimal" placeholder="0,00" required />
            <span aria-hidden="true">€</span>
          </span>
        </label>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <label class="field">
          <span>Intervall</span>
          <select v-model="form.interval" class="field-surface">
            <option v-for="(label, value) in intervalLabels" :key="value" :value="value">{{ label }}</option>
          </select>
        </label>
        <label class="field">
          <span>Kategorie</span>
          <select v-model="form.category" class="field-surface">
            <option v-for="[value, label] in categories" :key="value" :value="value">{{ label }}</option>
          </select>
        </label>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <label class="field">
          <span>{{ form.interval === 'once' ? 'Datum' : installment ? 'Erste Rate' : 'Erste Buchung' }}</span>
          <input v-model="form.startDate" class="field-surface" type="date" required />
        </label>
        <label v-if="recurring" class="field">
          <span>Enddatum <small>(optional)</small></span>
          <input v-model="form.endDate" class="field-surface" type="date" :min="form.startDate" />
        </label>
        <label v-if="installment" class="field">
          <span>Anzahl Monate</span>
          <input
            v-model="form.installmentMonths"
            class="field-surface"
            type="number"
            inputmode="numeric"
            min="2"
            max="600"
            step="1"
            placeholder="z. B. 12"
            required
          />
        </label>
      </div>

      <template v-if="installment">
        <label class="field">
          <span>Gesamtsumme <small>(optional)</small></span>
          <span class="field-surface amount">
            <input v-model="form.totalAmount" type="text" inputmode="decimal" placeholder="0,00" />
            <span aria-hidden="true">€</span>
          </span>
        </label>
        <p v-if="installmentSummary" class="-mt-1 text-sm text-muted-foreground">{{ installmentSummary }}</p>
      </template>

      <label class="field">
        <span>Notiz <small>(optional)</small></span>
        <textarea v-model="form.note" class="field-surface" rows="2" maxlength="500" />
      </label>

      <p v-if="error" role="alert" class="text-sm text-error-foreground">{{ error }}</p>

      <div class="mt-1 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" @click="open = false">Abbrechen</Button>
        <Button type="submit" :disabled="saving">{{ saving ? 'Speichern …' : 'Speichern' }}</Button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.type-toggle {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.25rem;
  padding: 0.25rem;
  border: 1px solid var(--input);
  border-radius: var(--control-radius);
  background: var(--field-background);
}

.type-toggle label {
  padding: 0.5rem;
  border-radius: calc(var(--control-radius) - 3px);
  color: var(--muted-foreground);
  font-size: 0.875rem;
  font-weight: 600;
  text-align: center;
  cursor: pointer;
  transition: background-color 0.2s, color 0.2s;
}

.type-toggle label:has(:focus-visible) {
  outline: 2px solid var(--ring);
  outline-offset: 2px;
}

.type-toggle label.active[data-type='expense'] {
  color: var(--expense-foreground);
  background: color-mix(in srgb, var(--expense-foreground) 16%, transparent);
}

.type-toggle label.active[data-type='income'] {
  color: var(--income-foreground);
  background: color-mix(in srgb, var(--income-foreground) 16%, transparent);
}

.field {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.375rem;
  font-size: 0.875rem;
}

.field > span:first-child {
  font-weight: 500;
}

.field small {
  color: var(--muted-foreground);
  font-weight: 400;
}

.field :is(input, select, textarea).field-surface,
.field .field-surface.amount {
  width: 100%;
  min-height: 2.5rem;
  padding: 0.5rem 0.75rem;
  outline: none;
}

.field select option {
  color: var(--foreground);
  background: var(--card);
}

.field input[type='date'] {
  color-scheme: dark;
}

.amount {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.amount input {
  width: 100%;
  min-width: 0;
  flex: 1;
  border: 0;
  outline: none;
  color: inherit;
  background: transparent;
  text-align: right;
}

.amount > span {
  color: var(--muted-foreground);
}

textarea.field-surface {
  resize: vertical;
}
</style>

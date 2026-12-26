<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Plus } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { AppDialog } from '@/components/ui/dialog'
import TransactionDialog from '@/components/TransactionDialog.vue'
import TransactionItem from '@/components/TransactionItem.vue'
import { ApiError, deleteTransaction, listTransactions, type Transaction } from '@/lib/transactions'

const items = ref<Transaction[]>([])
const loading = ref(true)
const error = ref('')
const dialogOpen = ref(false)
const editing = ref<Transaction | null>(null)
const pendingDelete = ref<Transaction | null>(null)
const confirmOpen = ref(false)
const swipedId = ref<string | null>(null)

const message = (err: unknown) =>
  err instanceof ApiError ? err.message : 'Die Aktion ist fehlgeschlagen. Bitte versuche es erneut.'

onMounted(async () => {
  try {
    items.value = await listTransactions()
  } catch (err) {
    error.value = message(err)
  } finally {
    loading.value = false
  }
})

function openCreate() {
  editing.value = null
  dialogOpen.value = true
}
function openEdit(transaction: Transaction) {
  swipedId.value = null
  editing.value = transaction
  dialogOpen.value = true
}
function onSaved(saved: Transaction) {
  const index = items.value.findIndex((item) => item.id === saved.id)
  if (index === -1) items.value.push(saved)
  else items.value[index] = saved
  items.value.sort((a, b) => b.startDate.localeCompare(a.startDate))
}

async function remove(transaction: Transaction) {
  error.value = ''
  try {
    await deleteTransaction(transaction.id)
    items.value = items.value.filter((item) => item.id !== transaction.id)
  } catch (err) {
    error.value = message(err)
  }
}
// A swipe already reveals the delete button, so touch users delete directly; the hover icon asks first.
function onDelete(transaction: Transaction) {
  if (swipedId.value === transaction.id) {
    swipedId.value = null
    void remove(transaction)
    return
  }
  pendingDelete.value = transaction
  confirmOpen.value = true
}
async function confirmDelete() {
  confirmOpen.value = false
  if (pendingDelete.value) await remove(pendingDelete.value)
}
</script>

<template>
  <section class="app-card p-6 sm:p-8" aria-labelledby="dashboard-title">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 id="dashboard-title" class="text-3xl font-semibold tracking-tight">Übersicht</h1>
      <Button type="button" @click="openCreate">
        <Plus />
        Hinzufügen
      </Button>
    </div>

    <p v-if="error" role="alert" class="mt-4 text-sm text-error-foreground">{{ error }}</p>

    <p v-if="loading" class="mt-6 text-muted-foreground">Einträge werden geladen …</p>
    <p v-else-if="!items.length && !error" class="mt-6 text-muted-foreground">
      Noch keine Einnahmen oder Ausgaben. Lege deinen ersten Eintrag über „Hinzufügen“ an.
    </p>
    <ul v-else class="mt-6 grid gap-2" aria-label="Einnahmen und Ausgaben">
      <TransactionItem
        v-for="item in items"
        :key="item.id"
        :transaction="item"
        :swiped="swipedId === item.id"
        @swipe="(open) => (swipedId = open ? item.id : null)"
        @edit="openEdit(item)"
        @delete="onDelete(item)"
      />
    </ul>
  </section>

  <TransactionDialog v-model:open="dialogOpen" :transaction="editing" @saved="onSaved" />

  <AppDialog
    v-model:open="confirmOpen"
    title="Eintrag löschen?"
    :description="pendingDelete ? `„${pendingDelete.name}“ wird endgültig gelöscht.` : undefined"
  >
    <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button type="button" variant="outline" @click="confirmOpen = false">Abbrechen</Button>
      <Button type="button" variant="destructive" @click="confirmDelete">Löschen</Button>
    </div>
  </AppDialog>
</template>

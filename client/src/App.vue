<script setup lang="ts">
import { Button } from '@/components/ui/button'

function click() {
  console.log('Hallo Welt')
}
</script>

<template>
  <div>
    <div>dies ist die Main Seite</div>
    <Button @click="click">Drück mich</Button>
  </div>
</template>

<style scoped></style>

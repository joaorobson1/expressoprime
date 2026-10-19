'use client'

import { useEffect } from 'react'

/**
 * Na tela de login, apaga as páginas guardadas pelo service worker.
 *
 * Elas têm dados pessoais (lista de embarque com nome e telefone). Num celular
 * compartilhado, o próximo motorista não pode abrir, offline, a viagem de outro.
 * (A fila de check-in não é apagada aqui: eventos não enviados são do usuário
 * anterior e só sobem quando ele entrar de novo.)
 */
export function ClearOfflineData() {
  useEffect(() => {
    if (!('caches' in window)) return
    void caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k === 'pages' || /rsc|html|others/.test(k)).map((k) => caches.delete(k))),
    )
  }, [])
  return null
}

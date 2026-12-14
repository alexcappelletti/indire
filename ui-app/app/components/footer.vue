<script setup lang="ts">
	const appConfig = useAppConfig();
</script>

<template>
	<v-footer
		class="app-footer d-flex align-center justify-center ga-2 flex-wrap"
		color="surface-light"
	>
		<div class="text-center mt-2">
			{{ new Date().getFullYear() }} <strong>Indire</strong> — Tutti i
			diritti riservati. <!--• Creato con ❤️ [nuxt]-->
			<span class="app-version">
				v{{ appConfig.appVersion }} · {{ appConfig.buildLabel }}
			</span>
		</div>
	</v-footer>
</template>

<style scoped lang="scss">
	.app-footer {
		width: 100%;
	}

	.app-version {
		margin-left: 8px;
		color: #3154a0;
		font-size: 11px;
		font-weight: 700;
	}

	@media (min-width: 960px) {
		.app-footer {
			height: 48px;
			min-height: 48px;
			max-height: 56px;
			padding: 8px 24px;
		}
	}
</style>

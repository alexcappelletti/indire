import { defineStore } from 'pinia';
import type { AuthUser } from '#shared/types/auth';
import type { ConversationMessage } from '#shared/types/conversation';
import type { ReferenceFile } from '#shared/types/api';
import type { UserMetacognitivePath } from '#shared/types/metacognition';
import { deriveMetacognitivePath } from '#shared/utils/metacognition';

export const useAppStore = defineStore('appStore', () => {
	const error = ref<string | null>(null);
	const title = ref<string>('InDire platform');
	const isLoggedIn = ref(false);
	const authUser = ref<AuthUser | null>(null);
	const conversationMessages = ref<ConversationMessage[]>([]);
	const referenceFiles = ref<ReferenceFile[]>([]);
	const userMetacognitivePath = ref<UserMetacognitivePath | null>(null);

	function setError(err: string | null) {
		if (err) {
			error.value = err;
		}
	}

	function addConversationMessage(message: ConversationMessage) {
		conversationMessages.value.push(message);
	}

	function clearConversationMessages() {
		conversationMessages.value = [];
		referenceFiles.value = [];
	}

	function setReferenceFiles(files: ReferenceFile[]) {
		referenceFiles.value = files;
	}

	function setReflectionSummary(text: string) {
		if (!userMetacognitivePath.value) return;

		userMetacognitivePath.value.path.summary = {
			text,
			updatedAt: new Date().toISOString(),
		};
	}

	function setCurrentMetacognitiveStep(stepNumber: number) {
		const currentPath = userMetacognitivePath.value?.path;
		if (!currentPath || !currentPath.steps.length) return;

		const currentStepNumber = Math.min(
			Math.max(Math.trunc(stepNumber), 1),
			currentPath.steps.length,
		);

		currentPath.steps = currentPath.steps.map((step) => ({
			...step,
			state:
				step.number < currentStepNumber
					? 'completed'
					: step.number === currentStepNumber
						? 'current'
						: 'upcoming',
		}));

		const completedSteps = Math.max(currentStepNumber - 1, 0);
		currentPath.progress.completedSteps = completedSteps;
		currentPath.progress.stepsToExplore = Math.max(
			currentPath.steps.length - completedSteps,
			0,
		);
		currentPath.progress.currentStepState = 'current';
		const derivedPath = deriveMetacognitivePath(currentPath);
		currentPath.progress = derivedPath.progress;
		currentPath.overview = derivedPath.overview;
	}

	function resetMetacognitivePath() {
		const currentPath = userMetacognitivePath.value?.path;
		if (!currentPath) return;

		currentPath.steps = currentPath.steps.map((step) => ({
			...step,
			state: 'upcoming',
		}));
		currentPath.summary = { text: '', updatedAt: '' };
		currentPath.progress.openQuestion = '';
		currentPath.progress.currentStepState = 'upcoming';
		currentPath.progress.completedSteps = 0;
		currentPath.progress.stepsToExplore = currentPath.steps.length;
		currentPath.overview = [];
	}

	function setLoggedIn(value: boolean) {
		isLoggedIn.value = value;
	}

	function setAuthUser(user: AuthUser) {
		authUser.value = user;
		isLoggedIn.value = true;
		userMetacognitivePath.value = null;
	}

	async function loadUserMetacognitivePath() {
		if (!authUser.value) return;
		userMetacognitivePath.value = await $fetch<UserMetacognitivePath>(
			'/api/metacognitive-path',
		);
	}

	async function logout() {
		authUser.value = null;
		isLoggedIn.value = false;
		userMetacognitivePath.value = null;

		try {
			await $fetch('/api/auth/logout', { method: 'POST' });
		} catch {
			// Lo stato locale resta comunque disconnesso.
		}
	}
	const getError = computed(() => error.value);
	const appTitle = computed(() => title.value);

	return {
		getError,
		setError,
		appTitle,
		isLoggedIn,
		setLoggedIn,
		authUser,
		setAuthUser,
		logout,
		conversationMessages,
		addConversationMessage,
		clearConversationMessages,
		resetMetacognitivePath,
		referenceFiles,
		setReferenceFiles,
		setReflectionSummary,
		setCurrentMetacognitiveStep,
		userMetacognitivePath,
		loadUserMetacognitivePath,
	};
});

import type { LearningStep } from '../types/learning.ts';
import type {
	MetacognitivePath,
	MetacognitiveOverviewItem,
	MetacognitiveProgress,
	ReflectionSummary,
	UserMetacognitivePath,
} from '../types/metacognition.ts';
import { deriveMetacognitivePath } from '../utils/metacognition.ts';

export const learningPathMock: LearningStep[] = [
	{ number: 1, title: 'Osservare i segnali', mapLabel: 'Osservare\ni segnali', state: 'upcoming' },
	{ number: 2, title: 'Organizzare le informazioni', mapLabel: 'Organizzare\nle informazioni', state: 'upcoming' },
	{ number: 3, title: 'Formulare ipotesi educative', mapLabel: 'Formulare\nipotesi\neducative', state: 'upcoming' },
	{ number: 4, title: 'Confrontare interpretazioni', mapLabel: 'Confrontare\ninterpretazioni', state: 'upcoming' },
	{ number: 5, title: 'Condividere e coinvolgere', mapLabel: 'Condividere\ne coinvolgere', state: 'upcoming' },
	{ number: 6, title: 'Orientare alla rete', mapLabel: 'Orientare\nalla rete', state: 'upcoming' },
	{ number: 7, title: "Pianificare l'azione educativa", mapLabel: "Pianificare\nl'azione\neducativa", state: 'upcoming' },
	{ number: 8, title: 'Verificare e riprogettare', mapLabel: 'Verificare\ne riprogettare', state: 'upcoming' },
];

export const reflectionSummaryMock: ReflectionSummary = {
	text: '',
	updatedAt: '',
};

export const metacognitiveProgressMock: MetacognitiveProgress = {
	openQuestion: '',
	currentStepState: 'upcoming',
};

export const overviewItemsMock: MetacognitiveOverviewItem[] = [];

export const metacognitivePathMock: MetacognitivePath = deriveMetacognitivePath({
	steps: learningPathMock,
	progress: metacognitiveProgressMock,
	summary: reflectionSummaryMock,
	overview: overviewItemsMock,
});

export const userMetacognitivePathMock: UserMetacognitivePath = {
	userId: 'mock-user-001',
	path: metacognitivePathMock,
};

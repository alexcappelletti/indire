import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { z } from 'zod';
import type { H3Event } from 'h3';
import type { ConversationMessage } from '#shared/types/conversation';
import type {
	ReferenceFile,
	StructuredAgentResponse,
} from '#shared/types/api';
import { AgentConversationModel } from '../models/agentConversation';
import { ResourceModel } from '../models/resource';
import { UserMetacognitivePathModel } from '../models/userMetacognitivePath';
import { ensureMongoConnection } from '../utils/mongoClient';

type CreateMessageInput = {
	message: string;
	userId: string;
	conversationId?: string;
};

type AgentMessageResult = {
	message: ConversationMessage;
	conversationId: string;
	responseId: string;
	referenceFiles: ReferenceFile[];
	structuredResponse: StructuredAgentResponse;
};

const SocraticResponseSchema = z.object({
	'chat-content': z.string(),
	'mc-path': z.object({
		'current-step-id': z.number().int().min(1).max(8),
	}),
	'short-reflexion': z.string(),
});

function getAgentClient(event: H3Event) {
	const config = useRuntimeConfig(event);
	if (!config.agentApiKey) {
		throw createError({
			statusCode: 503,
			statusMessage: 'OPENAI_API_KEY non configurata',
		});
	}

	return new OpenAI({ apiKey: config.agentApiKey });
}

async function resolveConversationId(
	event: H3Event,
	client: OpenAI,
	userId: string,
	requestedConversationId?: string,
) {
	await ensureMongoConnection(event);
	const storedConversation = await AgentConversationModel.findOne({ userId }).lean();

	if (requestedConversationId) {
		if (!storedConversation || storedConversation.conversationId !== requestedConversationId) {
			throw createError({
				statusCode: 409,
				statusMessage: 'La conversazione non appartiene all’utente corrente',
			});
		}
		return requestedConversationId;
	}

	if (storedConversation?.conversationId) return storedConversation.conversationId;

	const conversation = await client.conversations.create({
		metadata: {
			user_id: userId,
		},
	});
	return conversation.id;
}

export async function createAgentMessage(
	event: H3Event,
	input: CreateMessageInput,
): Promise<AgentMessageResult> {
	const config = useRuntimeConfig(event);
	if (!config.agentModel) {
		throw createError({
			statusCode: 503,
			statusMessage: 'OPENAI_MODEL non configurato',
		});
	}

	const client = getAgentClient(event);
	const conversationId = await resolveConversationId(
		event,
		client,
		input.userId,
		input.conversationId,
	);
	const instructions = [
		config.agentSystemPrompt,
		config.agentPrompt,
		config.agentVectorStoreId
			? 'Quando la risposta richiede contenuti della piattaforma, devi usare File Search in questo turno. Non basarti soltanto sul contesto dei turni precedenti: cerca nuovamente i materiali pertinenti e usa i risultati per fondare la risposta.'
			: '',
	]
		.filter(Boolean)
		.join('\n\n');
	const structuredOutputInstruction = [
		instructions,
		'Restituisci la risposta esclusivamente come JSON valido secondo lo schema richiesto.',
		'Non aggiungere testo fuori dall\'oggetto JSON.',
	].filter(Boolean).join('\n\n');
	const fileSearchTool = config.agentVectorStoreId
		? {
			type: 'file_search' as const,
			vector_store_ids: [config.agentVectorStoreId],
		}
		: undefined;
	const skillTool = config.agentSkillId
		? {
			type: 'shell' as const,
			environment: {
				type: 'container_auto' as const,
				skills: [
					{
						type: 'skill_reference' as const,
						skill_id: config.agentSkillId,
						...(config.agentSkillVersion
							? { version: config.agentSkillVersion }
							: {}),
					},
				],
			},
		}
		: undefined;
	const tools = [fileSearchTool, skillTool].filter(
		(tool): tool is NonNullable<typeof tool> => Boolean(tool),
	);

	console.log('[agent] response configuration', JSON.stringify({
		vectorStoreId: config.agentVectorStoreId,
		skillId: config.agentSkillId,
		skillVersion: config.agentSkillVersion,
		hasInstructions: Boolean(instructions),
	}));
		
	const response = await client.responses.parse({
		model: config.agentModel,
		conversation: conversationId,
		store: true,
		instructions: structuredOutputInstruction,
		input: [{ role: 'user', content: input.message }],
		tools: tools.length ? tools : undefined,
		include: ['file_search_call.results'],
		text: {
			format: zodTextFormat(
				SocraticResponseSchema,
				'socratic_agent_response',
			),
		},
	});

	const parsedResponse = response.output_parsed;
	if (!parsedResponse) {
		throw createError({
			statusCode: 502,
			statusMessage: 'OpenAI ha restituito una risposta non strutturata o rifiutata',
		});
	}

	const text = parsedResponse['chat-content'].trim();
	const shortReflexion = parsedResponse['short-reflexion'].trim();
	const currentStepId = parsedResponse['mc-path']['current-step-id'];
	if (!text) {
		throw createError({
			statusCode: 502,
			statusMessage: 'OpenAI ha restituito una risposta vuota',
		});
	}

	const storedPath = await UserMetacognitivePathModel.findOne({
		userId: input.userId,
	}).lean();
	const pathSteps = storedPath?.path.steps ?? [];
	const boundedStepId = Math.min(
		Math.max(currentStepId, 1),
		pathSteps.length || currentStepId,
	);
	const completedSteps = Math.max(boundedStepId - 1, 0);
	const updatedSteps = pathSteps.map((step) => ({
		...step,
		state:
			step.number < boundedStepId
				? 'completed'
				: step.number === boundedStepId
					? 'current'
					: 'upcoming',
	}));

	await UserMetacognitivePathModel.updateOne(
		{ userId: input.userId },
		{
			$set: {
				'path.summary': {
					text: shortReflexion,
					updatedAt: new Date().toISOString(),
				},
				...(updatedSteps.length
					? {
						'path.steps': updatedSteps,
						'path.progress.completedSteps': completedSteps,
						'path.progress.stepsToExplore': Math.max(
							updatedSteps.length - completedSteps,
							0,
						),
						'path.progress.currentStepState': 'current',
					}
					: {}),
			},
		},
	);

	type SearchResult = {
		filename?: string;
		score?: number;
		text?: string;
		attributes?: Record<string, string | number | boolean> | null;
	};

	const searchResults: SearchResult[] = response.output.flatMap((item) =>
		item.type === 'file_search_call' ? (item.results ?? []) : [],
	);

	console.log('[agent] OpenAI file_search results', searchResults.map((result) => ({
		fileId: result.file_id,
		filename: result.filename,
		score: result.score,
		attributes: result.attributes,
	})));

	// Temporaneamente non usiamo le annotazioni file_citation del messaggio:
	// i riferimenti del pannello devono provenire esclusivamente dai risultati
	// restituiti dalla chiamata file_search.
	// const citedFiles: SearchResult[] = response.output.flatMap((item) => {
	// 	if (item.type !== 'message') return [];
	// 
	// 	return item.content.flatMap((content) => {
	// 		if (content.type !== 'output_text') return [];
	// 
	// 		return content.annotations
	// 			.filter((annotation) => annotation.type === 'file_citation')
	// 			.map((annotation) => ({ filename: annotation.filename }));
	// 	});
	// });
	const filenames = [...new Set(
		searchResults
			.map((result) => result.filename)
			.filter((filename): filename is string => Boolean(filename)),
	)];
	const resources = filenames.length
		? await ResourceModel.find({ filename: { $in: filenames } })
			.select({ title: 1, filename: 1 })
			.lean()
		: [];
	const resourceByFilename = new Map(resources.map((resource) => [resource.filename, resource]));

	const referenceFiles = searchResults.reduce<ReferenceFile[]>((files, result) => {
		if (!result.filename) return files;
		const existing = files.find((file) => file.filename === result.filename);
		// Le annotazioni file_citation non espongono lo score. Manteniamo -1
		// internamente per distinguerlo da un punteggio reale pari a zero.
		const relevance =
			typeof result.score === 'number'
				? Math.round(result.score * 100)
				: -1;
		if (existing) {
			existing.relevance = Math.max(existing.relevance, relevance);
			if (!existing.highlight && result.text?.trim()) {
				existing.highlight = result.text.trim();
			}
			return files;
		}
		const resource = resourceByFilename.get(result.filename);
		const metadataTitle = result.attributes?.title;
		files.push({
			relevance,
			title: resource?.title || (typeof metadataTitle === 'string' ? metadataTitle : result.filename),
			filename: result.filename,
			highlight: result.text?.trim() || '',
		});
		return files;
	}, []);
	referenceFiles.sort((a, b) => b.relevance - a.relevance);

	// Se OpenAI ha restituito solo file_citation, non è disponibile uno score
	// numerico. Usiamo allora una stima basata sull'ordine dei risultati.
	referenceFiles.forEach((file, index) => {
		if (file.relevance < 0) {
			file.relevance = Math.max(1, 100 - index * 10);
		}
	});

	const storedConversation = await AgentConversationModel.findOne({
		userId: input.userId,
	}).lean();
	const previousReferenceFiles = (storedConversation?.referenceFiles ?? []) as ReferenceFile[];
	const mergedReferenceFiles = [...previousReferenceFiles, ...referenceFiles]
		.reduce<ReferenceFile[]>((files, file) => {
			const existing = files.find((item) => item.filename === file.filename);
			if (!existing) {
				files.push({ ...file });
				return files;
			}

			if (file.relevance > existing.relevance) {
				existing.relevance = file.relevance;
			}
			if (file.title && !existing.title) existing.title = file.title;
			if (file.highlight && file.highlight.length > existing.highlight.length) {
				existing.highlight = file.highlight;
			}
			return files;
		}, [])
		.sort((a, b) => b.relevance - a.relevance);

	console.log('[agent] reference files found', {
		responseId: response.id,
		conversationId,
		currentCount: referenceFiles.length,
		count: mergedReferenceFiles.length,
		files: mergedReferenceFiles.map((file, index) => ({
			index,
			filename: file.filename,
			title: file.title,
			relevance: file.relevance,
		})),
	});

	await AgentConversationModel.updateOne(
		{ userId: input.userId },
		{
			$set: {
				conversationId,
				lastResponseId: response.id,
				referenceFiles: mergedReferenceFiles,
			},
		},
		{ upsert: true },
	);

	return {
		message: {
			role: 'agent',
			text,
			time: new Date().toISOString(),
		},
		conversationId,
		responseId: response.id,
		referenceFiles: mergedReferenceFiles,
		structuredResponse: parsedResponse,
	};
}

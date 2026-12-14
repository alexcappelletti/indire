import OpenAI from 'openai';
import { readSession } from '../../utils/auth-session';
import { ensureMongoConnection } from '../../utils/mongoClient';
import { AgentConversationModel } from '../../models/agentConversation';
import { UserMetacognitivePathModel } from '../../models/userMetacognitivePath';

export default defineEventHandler(async (event) => {
	const session = readSession(event);
	if (!session) {
		throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta' });
	}

	await ensureMongoConnection(event);
	const config = useRuntimeConfig(event);
	const storedConversation = await AgentConversationModel.findOne({
		userId: session.sub,
	}).lean();

	if (storedConversation?.conversationId) {
		if (!config.agentApiKey) {
			throw createError({
				statusCode: 503,
				statusMessage: 'OPENAI_API_KEY non configurata',
			});
		}

		try {
			const client = new OpenAI({ apiKey: config.agentApiKey });
			await client.conversations.delete(storedConversation.conversationId);
		} catch (error: any) {
			const status = error?.status ?? error?.statusCode;
			if (status !== 404) {
				console.error('Impossibile eliminare la conversazione OpenAI', error);
				throw createError({
					statusCode: 502,
					statusMessage: 'Impossibile eliminare la conversazione OpenAI',
				});
			}
		}
	}

	await AgentConversationModel.deleteOne({ userId: session.sub });

	const storedPath = await UserMetacognitivePathModel.findOne({
		userId: session.sub,
	}).lean();
	if (storedPath?.path) {
		const resetSteps = storedPath.path.steps.map((step) => ({
			...step,
			state: 'upcoming',
		}));
		await UserMetacognitivePathModel.updateOne(
			{ userId: session.sub },
			{
				$set: {
					'path.steps': resetSteps,
					'path.progress.completedSteps': 0,
					'path.progress.stepsToExplore': resetSteps.length,
					'path.progress.currentStepState': 'upcoming',
					'path.progress.openQuestion': '',
					'path.summary': { text: '', updatedAt: '' },
					'path.overview': [],
				},
			},
		);
	}

	return {
		success: true,
		conversationId: storedConversation?.conversationId ?? null,
	};
});

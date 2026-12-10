import OpenAI from 'openai';
import { readSession } from '../../utils/auth-session';
import { ensureMongoConnection } from '../../utils/mongoClient';
import { AgentConversationModel } from '../../models/agentConversation';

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

	return {
		success: true,
		conversationId: storedConversation?.conversationId ?? null,
	};
});

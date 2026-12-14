import mongoose from 'mongoose';

const referenceFileSchema = new mongoose.Schema(
	{
		relevance: { type: Number, required: true },
		title: { type: String, required: true, trim: true },
		filename: { type: String, required: true, trim: true },
		highlight: { type: String, default: '' },
	},
	{ _id: false },
);

const agentConversationSchema = new mongoose.Schema(
	{
		userId: { type: String, required: true, trim: true, unique: true, index: true },
		conversationId: { type: String, required: true, trim: true },
		lastResponseId: { type: String, trim: true },
		referenceFiles: { type: [referenceFileSchema], default: [] },
	},
	{ timestamps: true, collection: 'agentConversations' },
);

export const AgentConversationModel =
	mongoose.models.AgentConversation ||
	mongoose.model('AgentConversation', agentConversationSchema);

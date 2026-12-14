const baseVersion = '0.1.0';
const buildDate = new Date().toISOString().slice(0, 10).replaceAll('-', '');
const commitSha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || 'local';

export default defineAppConfig({
	appVersion: baseVersion,
	buildLabel: `build ${buildDate}-${commitSha}`,
});

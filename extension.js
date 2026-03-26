const path = require('path');
const vscode = require('vscode');
const { LanguageClient, TransportKind } = require('vscode-languageclient/node');

let client = null;

function activate(context) {
	const serverModule = context.asAbsolutePath(path.join('server', 'server.js'));

	const serverOptions = {
		run: {
			module: serverModule,
			transport: TransportKind.stdio
		},
		debug: {
			module: serverModule,
			transport: TransportKind.stdio,
			options: {
				execArgv: ['--nolazy', '--inspect=6009']
			}
		}
	};

	const clientOptions = {
		documentSelector: [{ scheme: 'file', language: 'jref' }],
		synchronize: {
			fileEvents: vscode.workspace.createFileSystemWatcher('**/*.jref')
		}
	};

	client = new LanguageClient(
		'jrefLanguageServer',
		'JRef Language Server',
		serverOptions,
		clientOptions
	);

	void client.start();
}

async function deactivate() {
	if (!client) {
		return;
	}

	await client.stop();
	client = null;
}

module.exports = {
	activate,
	deactivate
};

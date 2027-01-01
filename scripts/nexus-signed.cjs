const required = (key, pattern = /^.+$/) => {
  const value = process.env[key]
  if (!value || !pattern.test(value))
    throw Error('Fehlende oder ungültige Release-Konfiguration: ' + key)
  return value
}
module.exports = () => {
  const common = { extends: './electron-builder.yml', forceCodeSigning: true, publish: null }
  if (process.platform === 'win32') {
    const name = /^[A-Za-z0-9][A-Za-z0-9-]{0,62}$/
    return {
      ...common,
      win: {
        signExecutable: true,
        azureSignOptions: {
          publisherName: required('NEXUS_PUBLISHER'),
          endpoint: required(
            'NEXUS_ENDPOINT',
            /^https:\/\/[a-z0-9-]+\.codesigning\.azure\.net\/?$/,
          ),
          certificateProfileName: required('NEXUS_PROFILE', name),
          codeSigningAccountName: required('NEXUS_ACCOUNT', name),
          fileDigest: 'SHA256',
          timestampDigest: 'SHA256',
          timestampRfc3161: 'http://timestamp.acs.microsoft.com',
        },
      },
    }
  }
  if (process.platform === 'darwin') {
    required('APPLE_TEAM_ID', /^[A-Z0-9]{10}$/)
    for (const key of ['CSC_LINK', 'CSC_KEY_PASSWORD', 'APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD'])
      required(key)
    return {
      ...common,
      mac: {
        identity: required('NEXUS_MAC_IDENTITY', /^(?!-$).+$/),
        hardenedRuntime: true,
        notarize: true,
      },
      dmg: { sign: true },
    }
  }
  throw Error('Windows oder macOS erforderlich.')
}

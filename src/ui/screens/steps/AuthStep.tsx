import React, { useEffect, useState } from 'react'
import { Box, Text } from 'ink'
import Spinner from 'ink-spinner'
import { checkCLIInstalled, ensureCodexLogin, verifyClaudeAuth } from '../../../auth/automated-oauth.js'
import { deleteCredential, storeClaudeToken, storeGeminiKey } from '../../../auth/keychain.js'
import { TextInput } from '../../components/index.js'

interface AuthStepProps {
  provider: 'claude' | 'codex' | 'gemini'
  onComplete: () => void
  onError: (error: Error) => void
}

export function AuthStep({ provider, onComplete, onError }: AuthStepProps) {
  const [status, setStatus] = useState<'checking' | 'authenticating' | 'success' | 'error' | 'input'>('checking')
  const [errorMessage, setErrorMessage] = useState<string>('')

  useEffect(() => {
    if (provider === 'claude') {
      setStatus('input')
      return
    }

    if (provider === 'gemini') {
      setStatus('input')
      return
    }

    async function authenticate() {
      try {
        setStatus('checking')
        const installed = await checkCLIInstalled(provider)
        if (!installed) {
          setErrorMessage(
            provider === 'claude'
              ? 'Claude Code CLI not installed. Install from: https://claude.ai/download'
              : 'Codex CLI not installed. Install from: https://openai.com/codex'
          )
          setStatus('error')
          return
        }

        setStatus('authenticating')
        const result = await ensureCodexLogin({ quiet: true })

        if (result.success) {
          setStatus('success')
          setTimeout(onComplete, 1000)
          return
        }

        const error = result.error || 'Authentication failed'
        setErrorMessage(error)
        setStatus('error')
      } catch (error: any) {
        const message = error?.message || 'Unexpected error during authentication'
        setErrorMessage(message)
        setStatus('error')
        onError(new Error(message))
      }
    }

    authenticate()
  }, [provider])

  if (provider === 'gemini') {
    return (
      <Box flexDirection="column">
        <Text bold>Gemini API Key</Text>
        <Box marginY={1} flexDirection="column">
          <Text color="#888">Create an API key in Google AI Studio and paste it here.</Text>
        </Box>
        <Box marginY={1}>
          <TextInput
            label="Enter your Google AI API key:"
            placeholder="AIza..."
            onSubmit={async (value) => {
              try {
                await storeGeminiKey(value)
                onComplete()
              } catch (error: any) {
                const message = error?.message || 'Failed to store API key'
                setErrorMessage(message)
                onError(new Error(message))
              }
            }}
          />
        </Box>
        <Box marginTop={1}>
          <Text color="#666">Your key is stored securely in the system keychain</Text>
        </Box>
        {errorMessage && (
          <Box marginTop={1}>
            <Text color="red">✗ {errorMessage}</Text>
          </Box>
        )}
      </Box>
    )
  }

  if (provider === 'claude') {
    return (
      <Box flexDirection="column">
        <Text bold>Anthropic token (paste setup-token)</Text>
        <Box marginY={1} flexDirection="column">
          <Text color="#888">Run <Text bold color="#fff">claude setup-token</Text> elsewhere, then paste the token here.</Text>
        </Box>
        <Box marginY={1}>
          {status === 'authenticating' ? (
            <Text color="#888">
              <Spinner type="dots" /> Validating token...
            </Text>
          ) : (
            <TextInput
              label=""
              placeholder="sk-ant-..."
              onSubmit={async (value) => {
                const token = value.trim()
                if (!token) {
                  setErrorMessage('Token cannot be empty.')
                  return
                }
                try {
                  setStatus('authenticating')
                  await storeClaudeToken(token)
                  const result = await verifyClaudeAuth()
                  if (result.success) {
                    onComplete()
                    return
                  }
                  await deleteCredential('claude', 'oauth-token')
                  setErrorMessage(result.error || 'Claude authentication failed.')
                  setStatus('error')
                } catch (error: any) {
                  const message = error?.message || 'Failed to store token'
                  setErrorMessage(message)
                  setStatus('error')
                  onError(new Error(message))
                }
              }}
            />
          )}
        </Box>
        <Box marginTop={1}>
          <Text color="#666">Your token is stored securely in the system keychain</Text>
        </Box>
        {errorMessage && (
          <Box marginTop={1}>
            <Text color="red">✗ {errorMessage}</Text>
          </Box>
        )}
      </Box>
    )
  }

  const providerName = provider === 'claude' ? 'Claude Code' : 'Codex'

  return (
    <Box flexDirection="column">
      <Text bold>Signing in to {providerName}</Text>
      <Box marginY={1} flexDirection="column">
        {status === 'checking' && (
          <Box>
            <Text color="#888">
              <Spinner type="dots" /> Checking for {provider} CLI...
            </Text>
          </Box>
        )}

        {status === 'authenticating' && (
          <Box flexDirection="column">
            <Text>Launching {providerName} login...</Text>
            <Text color="#888">A browser window should open for authentication.</Text>
            <Box marginTop={1}>
              <Text color="#888">
                <Spinner type="dots" /> Complete the sign-in in your browser to continue...
              </Text>
            </Box>
          </Box>
        )}

        {status === 'success' && (
          <Text color="green">✓ Authentication successful!</Text>
        )}

        {status === 'error' && (
          <Box flexDirection="column">
            <Text color="red">✗ Authentication failed</Text>
            <Box marginTop={1}>
              <Text color="#888">{errorMessage}</Text>
            </Box>
          </Box>
        )}

      </Box>
    </Box>
  )
}

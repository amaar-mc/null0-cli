import React from 'react'
import { render } from 'ink'
import { SetupWizard, type SetupData } from './screens/SetupWizard.js'

export interface SetupWizardResult {
  completed: boolean
  data?: SetupData
}

export async function runSetupWizard(): Promise<SetupWizardResult> {
  let completed = false
  let data: SetupData | undefined

  const app = render(
    React.createElement(SetupWizard, {
      onComplete: (payload) => {
        completed = true
        data = payload
        app.unmount()
      },
      onCancel: () => {
        app.unmount()
      }
    })
  )

  await app.waitUntilExit()
  return { completed, data }
}

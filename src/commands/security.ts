import { Command } from 'commander'
import { verifyAndFixPermissions, getPermissionsReport } from '../storage/security.js'

export const securityCommand = new Command('security')
  .description('Audit and fix file permissions for sensitive context files')
  .option('--fix', 'Automatically fix insecure file permissions')
  .action(async (options: { fix?: boolean }) => {
    if (options.fix) {
      console.log('🔒 Checking and fixing file permissions...\n')
      const fixed = await verifyAndFixPermissions()

      if (fixed.length === 0) {
        console.log('✅ All sensitive files have secure permissions (0600)')
      } else {
        console.log('✅ Fixed permissions for the following files:')
        for (const file of fixed) {
          console.log(`   - ${file}`)
        }
      }
      return
    }

    console.log('🔒 Security Audit - File Permissions\n')
    const report = await getPermissionsReport()

    let allSecure = true
    for (const entry of report) {
      const status = entry.secure ? '✅' : '❌'
      const fileName = entry.path.split('/').pop() || entry.path
      console.log(`${status} ${fileName.padEnd(20)} [${entry.mode}]`)

      if (!entry.secure && entry.mode !== 'N/A (file does not exist)') {
        allSecure = false
      }
    }

    console.log('')
    if (allSecure) {
      console.log('✅ All sensitive files have secure permissions')
    } else {
      console.log('⚠️  Some files have insecure permissions')
      console.log('\nRun `null0 security --fix` to set secure permissions (0600)')
    }
  })

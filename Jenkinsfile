// Lock-in CI/CD pipeline (Jenkins declarative pipeline).
//
// Every branch: install → quality checks (format, lint, typecheck, in parallel) → tests → build →
// dependency audit. On `main`: smoke-test the live site once Render and Vercel have put this commit live.
//
// Deploying (since 24 Dec 2026): Vercel and Render deploy `main` themselves, straight from GitHub, once the
// GitHub Actions checks pass. Jenkins does NOT deploy by default, so the same commit never goes out twice.
// The deploy stages are still here for a manual redeploy: "Build with Parameters" → tick DEPLOY.
// Setup: docs/deployment.md, section "Jenkins".
//
// Credentials it uses (Jenkins → Manage Jenkins → Credentials, kind "Secret text"; the first four only
// matter when you tick DEPLOY):
//   render-deploy-hook   Render → lock-in-api → Settings → Deploy Hook (a URL)
//   vercel-token         Vercel → Account Settings → Tokens
//   vercel-org-id        orgId from apps/web/.vercel/project.json after `npx vercel link`
//   vercel-project-id    projectId from the same file
//   lockin-site-url      your live website address, https://lock-in-88ua.vercel.app
//   lockin-api-url       your Render address, https://lock-in-api.onrender.com

pipeline {
  agent any

  options {
    timestamps()
    timeout(time: 45, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '20'))
    disableConcurrentBuilds()
  }

  parameters {
    booleanParam(name: 'DEPLOY', defaultValue: false,
      description: 'Also push this build to Render and Vercel (normally they deploy from GitHub on their own)')
  }

  // Jenkins on your PC can't receive GitHub webhooks (it isn't on the internet), so it checks the
  // repo for new commits every 5 minutes instead.
  triggers {
    pollSCM('H/5 * * * *')
  }

  environment {
    CI = 'true'
    HUSKY = '0' // don't install git hooks on the build machine
    npm_config_cache = "${WORKSPACE}/.npm-cache"
  }

  stages {
    stage('Tools') {
      steps {
        sh 'node --version && npm --version'
      }
    }

    stage('Install') {
      steps {
        sh 'npm ci'
      }
    }

    stage('Build shared package') {
      // Shared types are compiled first: lint and typecheck of the apps read them.
      steps {
        sh 'npm run build -w @lockin/shared'
      }
    }

    stage('Checks') {
      parallel {
        stage('Format') {
          steps { sh 'npm run format:check' }
        }
        stage('Lint') {
          steps { sh 'npm run lint' }
        }
        stage('Typecheck') {
          steps { sh 'npm run typecheck' }
        }
      }
    }

    stage('Test') {
      // Shared rules, API (against a throwaway in-memory MongoDB) and website component tests.
      steps {
        sh 'npm test'
      }
    }

    stage('Build') {
      steps {
        sh 'npm run build'
      }
    }

    stage('Dependency audit') {
      // Fails on high or critical advisories in packages that ship to production.
      steps {
        sh 'npm audit --omit=dev --audit-level=high'
      }
    }

    stage('Deploy API (Render)') {
      when { allOf { branch 'main'; expression { params.DEPLOY } } }
      steps {
        withCredentials([string(credentialsId: 'render-deploy-hook', variable: 'RENDER_HOOK')]) {
          sh 'curl --fail --silent --show-error -X POST "$RENDER_HOOK" > /dev/null && echo "Render deploy started"'
        }
      }
    }

    stage('Deploy website (Vercel)') {
      when { allOf { branch 'main'; expression { params.DEPLOY } } }
      steps {
        withCredentials([
          string(credentialsId: 'vercel-token', variable: 'VERCEL_TOKEN'),
          string(credentialsId: 'vercel-org-id', variable: 'VERCEL_ORG_ID'),
          string(credentialsId: 'vercel-project-id', variable: 'VERCEL_PROJECT_ID')
        ]) {
          sh '''
            npx --yes vercel@latest pull --yes --environment=production --token="$VERCEL_TOKEN"
            npx --yes vercel@latest build --prod --token="$VERCEL_TOKEN"
            npx --yes vercel@latest deploy --prebuilt --prod --token="$VERCEL_TOKEN" > vercel-url.txt
            echo "Website deployed: $(cat vercel-url.txt)"
          '''
        }
      }
    }

    stage('Smoke test') {
      when { branch 'main' }
      steps {
        withCredentials([
          string(credentialsId: 'lockin-site-url', variable: 'SITE_URL'),
          string(credentialsId: 'lockin-api-url', variable: 'API_URL')
        ]) {
          // Render deploys after the GitHub checks pass and then takes a few minutes to build (up to 20 min here). /health reports the commit it runs (RENDER_GIT_COMMIT),
          // so wait until it reports this build's commit, then check the website and that the website
          // reaches the API through its /api rewrite.
          sh '''
            want=$(echo "$GIT_COMMIT" | cut -c1-7)
            for i in $(seq 1 60); do
              got=$(curl --silent --max-time 20 "$API_URL/health" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{console.log(JSON.parse(s).version)}catch{}})")
              if [ "$got" = "$want" ]; then echo "API is running $want"; break; fi
              echo "Waiting for the new API version ($i/60): running '${got:-none}', want '$want'"; sleep 20
            done
            [ "$got" = "$want" ] || { echo "API never switched to $want"; exit 1; }
            curl --fail --silent --show-error --max-time 20 "$API_URL/health"
            curl --fail --silent --show-error --max-time 20 -o /dev/null "$SITE_URL/"
            curl --fail --silent --show-error --max-time 20 -o /dev/null "$SITE_URL/api/v1/auth/username-available?u=smoketest"
            echo "Smoke test passed"
          '''
        }
      }
    }
  }

  post {
    always {
      cleanWs(patterns: [[pattern: '.npm-cache/**', type: 'EXCLUDE']], deleteDirs: true, notFailBuild: true)
    }
    success { echo 'Pipeline passed.' }
    failure { echo 'Pipeline failed: open the red stage above to see why.' }
  }
}

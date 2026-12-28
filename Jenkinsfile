pipeline {
    agent any
    triggers { pollSCM('H/2 * * * *') }
    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        timeout(time: 150, unit: 'MINUTES')
        timestamps()
        buildDiscarder(logRotator(numToKeepStr: '12'))
    }
    tools {
        jdk 'JDK21'
        maven 'Maven-3.9'
        nodejs 'NodeJS-24'
    }
    environment {
        DOCKER_BUILDKIT = '1'
        ACCESS_DIR = '/run/ecomflow'
        VITE_API_BASE_URL = '/api/v1'
    }
    stages {
        stage('Source main') {
            steps {
                deleteDir()
                checkout scm
                sh '''set -eu
                    test "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)"
                    mkdir -p reports
                    gitleaks git . --redact --report-format json --report-path reports/secrets.json --exit-code 1
                '''
                script {
                    env.VERSION = sh(script: 'git rev-parse --short=12 HEAD', returnStdout: true).trim() + "-${BUILD_NUMBER}"
                }
            }
        }
        stage('Tests et couverture') {
            steps {
                sh 'mvn -B -ntp clean verify'
                dir('ecommerce-frontend') {
                    sh 'npm ci && npm run lint && npm test -- --reporter=junit --outputFile=junit.xml && npm run build'
                }
            }
            post {
                always {
                    junit testResults: 'target/surefire-reports/*.xml,ecommerce-frontend/junit.xml', allowEmptyResults: false
                }
            }
        }
        stage('SonarQube et SAST') {
            steps {
                withSonarQubeEnv('SonarQube') {
                    sh 'mvn -B -ntp sonar:sonar -Dsonar.qualitygate.wait=true -Dsonar.qualitygate.timeout=600'
                    dir('ecommerce-frontend') {
                        script {
                            def scanner = tool 'SonarScanner'
                            withEnv(["SCANNER_HOME=${scanner}"]) {
                                sh '"$SCANNER_HOME/bin/sonar-scanner" -Dsonar.qualitygate.wait=true -Dsonar.qualitygate.timeout=600'
                            }
                        }
                    }
                }
            }
        }
        stage('Dépendances et images') {
            steps {
                sh '''set -eu
                    (cd ecommerce-frontend && npm audit --audit-level=high --json > ../reports/npm.json)
                    trivy fs --timeout 30m --scanners vuln --severity CRITICAL --exit-code 1 --format json --output reports/dependencies.json .
                    docker build --pull -t "$REGISTRY_PREFIX/ecomflow-backend:$VERSION" .
                    docker build --pull -t "$REGISTRY_PREFIX/ecomflow-frontend:$VERSION" ecommerce-frontend
                    for app in backend frontend; do
                      trivy image --timeout 30m --scanners vuln --severity CRITICAL --exit-code 1 --format json --output "reports/$app.json" "$REGISTRY_PREFIX/ecomflow-$app:$VERSION"
                    done
                '''
            }
        }
        stage('Publication GHCR') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'registry', usernameVariable: 'U', passwordVariable: 'P')]) {
                    sh '''set +x
                        set -eu
                        export DOCKER_CONFIG=$(mktemp -d)
                        trap 'rm -rf "$DOCKER_CONFIG"' EXIT
                        printf %s "$P" | docker login ghcr.io -u "$U" --password-stdin
                        for app in backend frontend; do
                          image="$REGISTRY_PREFIX/ecomflow-$app:$VERSION"
                          docker push "$image"
                          docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$image" | grep "^$REGISTRY_PREFIX/ecomflow-$app@sha256:" | head -1 > "reports/$app.ref"
                          test -s "reports/$app.ref"
                        done
                    '''
                }
            }
        }
        stage('Développement et recette') {
            steps {
                sh '''set -eu
                    for ns in dev recette; do bash ci/release.sh "$ns" "$(cat reports/backend.ref)" "$(cat reports/frontend.ref)"; done
                '''
            }
        }
        stage('Production') {
            steps {
                timeout(time: 20, unit: 'MINUTES') {
                    input message: "Valider en production les deux images ${env.VERSION} vérifiées en recette ?", ok: 'Déployer'
                }
                sh 'bash ci/release.sh prod "$(cat reports/backend.ref)" "$(cat reports/frontend.ref)"'
            }
        }
    }
    post {
        always {
            archiveArtifacts artifacts: 'reports/**,target/site/jacoco/**,target/surefire-reports/*.xml,ecommerce-frontend/coverage/**,ecommerce-frontend/junit.xml', allowEmptyArchive: true, fingerprint: true
        }
        cleanup { deleteDir() }
    }
}

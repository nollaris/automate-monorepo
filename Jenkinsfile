pipeline {
    agent any

    options {
        buildDiscarder(logRotator(numToKeepStr: '20'))
        disableConcurrentBuilds()
        timestamps()
        timeout(time: 30, unit: 'MINUTES')
    }

    environment {
        CI = 'true'
        NEXT_TELEMETRY_DISABLED = '1'
        API_URL = 'http://api:8000'
        TEST_POSTGRES_USER = 'automate'
        TEST_POSTGRES_PASSWORD = 'automate_test_password'
        TEST_POSTGRES_DB = 'automate_test'
        PG_CONTAINER_NAME = "automate-pg-test-${env.BUILD_NUMBER}"
    }

    stages {
        stage('Setup Dependencies') {
            steps {
                sh '''
                    set -euo pipefail
                    corepack enable || true
                    pnpm install --frozen-lockfile
                    pnpm setup:api
                '''
            }
        }

        stage('Generate API Client') {
            steps {
                sh 'pnpm generate:client'
            }
        }

        stage('Static Checks') {
            parallel {
                stage('Format Check') {
                    steps {
                        sh 'pnpm format:check'
                    }
                }
                stage('Lint') {
                    steps {
                        sh 'pnpm lint'
                    }
                }
                stage('Typecheck') {
                    steps {
                        sh 'pnpm check-types'
                    }
                }
            }
        }

        stage('Test') {
            parallel {
                stage('Web Tests (Vitest)') {
                    steps {
                        sh 'pnpm --filter @repo/web test'
                    }
                }
                stage('API Tests (Pytest)') {
                    steps {
                        script {
                            try {
                                sh """
                                    set -euo pipefail
                                    docker rm -f "${PG_CONTAINER_NAME}" >/dev/null 2>&1 || true
                                    docker run -d --rm \\
                                        --name "${PG_CONTAINER_NAME}" \\
                                        -e POSTGRES_USER="${TEST_POSTGRES_USER}" \\
                                        -e POSTGRES_PASSWORD="${TEST_POSTGRES_PASSWORD}" \\
                                        -e POSTGRES_DB="${TEST_POSTGRES_DB}" \\
                                        -p 127.0.0.1::5432 \\
                                        postgres:16-alpine

                                    for i in \$(seq 1 30); do
                                        if docker exec "${PG_CONTAINER_NAME}" pg_isready -U "${TEST_POSTGRES_USER}" -d "${TEST_POSTGRES_DB}" >/dev/null 2>&1; then
                                            break
                                        fi
                                        sleep 1
                                    done

                                    docker exec "${PG_CONTAINER_NAME}" pg_isready -U "${TEST_POSTGRES_USER}" -d "${TEST_POSTGRES_DB}"
                                    PG_PORT=\$(docker port "${PG_CONTAINER_NAME}" 5432/tcp | head -n1 | awk -F: '{print \$NF}')
                                    export TEST_DATABASE_URL="postgresql://${TEST_POSTGRES_USER}:${TEST_POSTGRES_PASSWORD}@127.0.0.1:\${PG_PORT}/${TEST_POSTGRES_DB}"
                                    pnpm --filter @repo/api test
                                """
                            } finally {
                                sh "docker rm -f \"${PG_CONTAINER_NAME}\" >/dev/null 2>&1 || true"
                            }
                        }
                    }
                }
            }
        }

        stage('Build Docker Images') {
            parallel {
                stage('Build Web Image') {
                    steps {
                        sh """
                            docker build \\
                                -f .docker/web/Dockerfile \\
                                -t "automate-web:${BUILD_NUMBER}" \\
                                .
                        """
                    }
                }
                stage('Build API Image') {
                    steps {
                        sh """
                            docker build \\
                                -f .docker/api/Dockerfile \\
                                -t "automate-api:${BUILD_NUMBER}" \\
                                ./apps/api
                        """
                    }
                }
            }
        }
    }

    post {
        always {
            sh "docker rm -f \"${PG_CONTAINER_NAME}\" >/dev/null 2>&1 || true"
        }
    }
}

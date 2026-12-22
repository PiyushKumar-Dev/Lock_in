# Jenkins controller with Node.js, for running Lock-in's Jenkinsfile on your own computer.
# Build and start it with:  docker compose -f jenkins/docker-compose.yml up -d --build
FROM jenkins/jenkins:lts-jdk21

USER root
# Node.js 22 (the version in .nvmrc) from NodeSource, plus curl for the deploy and smoke-test steps.
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl ca-certificates gnupg \
  && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
  && apt-get install -y --no-install-recommends nodejs \
  && rm -rf /var/lib/apt/lists/* \
  && node --version && npm --version
USER jenkins

# The plugins the pipeline needs, installed at build time so the setup wizard has nothing to add.
COPY --chown=jenkins:jenkins plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --plugin-file /usr/share/jenkins/ref/plugins.txt

FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node platform/enterprise ./platform/enterprise
COPY --chown=node:node extensions/insurance ./extensions/insurance
COPY --chown=node:node extensions/healthcare ./extensions/healthcare
COPY --chown=node:node extensions/retail ./extensions/retail
COPY --chown=node:node reference-apps/enterprise-service ./reference-apps/enterprise-service
USER node
ENV HOST=0.0.0.0 PORT=8080
EXPOSE 8080
CMD ["node","reference-apps/enterprise-service/start.mjs"]

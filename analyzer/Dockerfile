FROM python:3.12-slim
WORKDIR /srv
COPY analyzer/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY analyzer/app ./app
COPY contract/ingredient-aliases.json ./contract/ingredient-aliases.json
ENV ALIASES_PATH=/srv/contract/ingredient-aliases.json
USER nobody
EXPOSE 8000
# PORT はホスティング先（Render など）が渡す。なければ 8000
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

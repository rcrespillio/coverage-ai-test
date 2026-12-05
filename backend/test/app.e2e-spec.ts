import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('API (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SQLITE_PATH = ':memory:';
    process.env.COVERAGE_THRESHOLD = '80';
    delete process.env.GITHUB_OWNER;
    delete process.env.GITHUB_REPO;
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('GET /api/health', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('GET /api/coverage returns no files', () => {
    return request(app.getHttpServer())
      .get('/api/coverage')
      .expect(200)
      .expect({ threshold: 80, scans: [], files: [] });
  });

  it('GET /api/repos returns no configured repos', () => {
    return request(app.getHttpServer())
      .get('/api/repos')
      .expect(200)
      .expect({ repos: [] });
  });

  it('GET /api/jobs returns no jobs', () => {
    return request(app.getHttpServer())
      .get('/api/jobs')
      .expect(200)
      .expect({ jobs: [] });
  });

  it('DELETE /api/jobs/:id returns 404 when missing', () => {
    return request(app.getHttpServer())
      .delete('/api/jobs/missing')
      .expect(404);
  });

  it('DELETE /api/jobs/failed returns no jobs', () => {
    return request(app.getHttpServer())
      .delete('/api/jobs/failed')
      .expect(200)
      .expect({ removed: 0, jobs: [] });
  });

  it('PATCH /api/coverage/threshold persists over the env default', async () => {
    await request(app.getHttpServer())
      .patch('/api/coverage/threshold')
      .send({ threshold: 65 })
      .expect(200)
      .expect((response) => {
        expect(response.body.threshold).toBe(65);
      });

    await request(app.getHttpServer())
      .get('/api/coverage')
      .expect(200)
      .expect((response) => {
        expect(response.body.threshold).toBe(65);
      });
  });

  it('PATCH /api/coverage/threshold rejects values outside 0-100', () => {
    return request(app.getHttpServer())
      .patch('/api/coverage/threshold')
      .send({ threshold: 140 })
      .expect(400);
  });

  afterEach(async () => {
    await app.close();
  });
});

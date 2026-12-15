import { Body, Controller, Get, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsInt, IsNotEmpty, IsString } from 'class-validator';
import request from 'supertest';
import { ApiExceptionFilter } from './api-exception.filter';
import { AppError } from './app-error';
import { createValidationPipe } from './validation.pipe';

class ValidateDto {
  @IsInt() typeId!: number;
  @IsString() @IsNotEmpty() docNumber!: string;
}

@Controller('t')
class TestController {
  @Post('validate') validate(@Body() body: ValidateDto) {
    return body;
  }
  @Get('conflict') conflict() {
    throw new AppError(409, 'DUPLICATE_FILE', 'Already stored.', { existingDocumentId: 7 });
  }
  @Get('boom') boom() {
    throw new Error('secret internal detail');
  }
}

describe('error format and validation', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ controllers: [TestController] }).compile();
    app = mod.createNestApplication({ logger: false });
    app.useGlobalFilters(new ApiExceptionFilter());
    app.useGlobalPipes(createValidationPipe());
    await app.init();
  });
  afterAll(() => app.close());

  it('AppError produces the ApiError body', async () => {
    const res = await request(app.getHttpServer()).get('/t/conflict').expect(409);
    expect(res.body).toEqual({
      statusCode: 409,
      error: 'Conflict',
      code: 'DUPLICATE_FILE',
      message: 'Already stored.',
      details: { existingDocumentId: 7 },
    });
  });

  it('validation failure lists each field', async () => {
    const res = await request(app.getHttpServer()).post('/t/validate').send({}).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    const fields = res.body.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['typeId', 'docNumber']));
    for (const d of res.body.details) expect(typeof d.message).toBe('string');
  });

  it('rejects unknown properties and names them', async () => {
    const res = await request(app.getHttpServer())
      .post('/t/validate')
      .send({ typeId: 1, docNumber: 'a', extra: 1 })
      .expect(400);
    expect(res.body.details.map((d: { field: string }) => d.field)).toContain('extra');
  });

  it('unknown route returns JSON 404 with code NOT_FOUND', async () => {
    const res = await request(app.getHttpServer()).get('/nope').expect(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body).toMatchObject({ statusCode: 404, error: 'Not Found', code: 'NOT_FOUND' });
  });

  it('unexpected error returns a safe 500', async () => {
    const res = await request(app.getHttpServer()).get('/t/boom').expect(500);
    expect(res.body.message).toBe('Unexpected server error.');
    expect(res.body).not.toHaveProperty('stack');
    expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
  });
});

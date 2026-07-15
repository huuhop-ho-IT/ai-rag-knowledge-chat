import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SendMessageDto {
  @ApiProperty({
    description: 'User message to send to the RAG pipeline. Will be embedded, retrieved against the knowledge base, and answered by the LLM.',
    example: 'How do I request a refund and how long does it take?',
    maxLength: 4000,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  content!: string;
}
